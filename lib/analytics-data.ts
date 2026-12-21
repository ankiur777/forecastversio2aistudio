import type { SupabaseClient } from '@supabase/supabase-js';
import {
  computeAnalytics,
  resolveDateRange,
  type RawApplication,
  type RawCall,
  type RawCommission,
  type RawDoc,
  type RawLead,
  type RawMember,
} from './analytics-engine';
import type {
  AnalyticsFilters,
  AnalyticsResponse,
  BranchRow,
  DatePreset,
  MarketingExpenseRow,
  RejectionReasonRow,
  ReportPermissions,
  SubDsaRow,
  SubDsaTransactionRow,
} from './analytics-types';
import { createUserSupabase, isAdmin, isMissingRpcError, type SessionUser } from './server-auth';

export const ADMIN_PERMISSIONS: ReportPermissions = {
  can_view_overview: true,
  can_view_lead_sources: true,
  can_view_products: true,
  can_view_banks: true,
  can_view_employees: true,
  can_view_monthly: true,
  can_view_pending: true,
  can_view_rejections: true,
  can_view_commissions: true,
  can_view_cac: true,
  can_view_funnel: true,
  can_view_branches: true,
  can_view_sub_dsas: true,
  can_export: true,
};

export const DEFAULT_EMPLOYEE_PERMISSIONS: ReportPermissions = {
  can_view_overview: true,
  can_view_lead_sources: false,
  can_view_products: true,
  can_view_banks: true,
  can_view_employees: false,
  can_view_monthly: false,
  can_view_pending: true,
  can_view_rejections: true,
  can_view_commissions: false,
  can_view_cac: false,
  can_view_funnel: true,
  can_view_branches: false,
  can_view_sub_dsas: false,
  can_export: false,
};

const VALID_PRESETS = new Set<DatePreset>([
  'today',
  'week',
  'month',
  'last_month',
  'quarter',
  'year',
  'custom',
  'all',
]);

export function parseAnalyticsFilters(url: URL): AnalyticsFilters {
  const rawPreset = (url.searchParams.get('preset') || 'month') as DatePreset;
  const preset: DatePreset = VALID_PRESETS.has(rawPreset) ? rawPreset : 'month';
  const from = url.searchParams.get('from') || '';
  const to = url.searchParams.get('to') || '';
  const range = resolveDateRange(preset, from, to);
  return {
    preset,
    from: range.from,
    to: range.to,
    bank: url.searchParams.get('bank') || 'All',
    employee: url.searchParams.get('employee') || 'All',
    category: url.searchParams.get('category') || 'All',
    source: url.searchParams.get('source') || 'All',
    branch: url.searchParams.get('branch') || 'All',
    status: url.searchParams.get('status') || 'All',
  };
}

export async function getEffectivePermissions(
  sb: SupabaseClient,
  user: Pick<SessionUser, 'uid' | 'role'>
): Promise<{ permissions: ReportPermissions; migrationMissing: boolean }> {
  if (user.role === 'Super Admin') {
    return { permissions: ADMIN_PERMISSIONS, migrationMissing: false };
  }
  const { data, error } = await sb
    .from('report_permissions')
    .select('*')
    .eq('user_id', user.uid)
    .maybeSingle();

  if (error) {
    if (isMissingRpcError(error) || /does not exist|schema cache/i.test(error.message || '')) {
      return { permissions: DEFAULT_EMPLOYEE_PERMISSIONS, migrationMissing: true };
    }
    return { permissions: DEFAULT_EMPLOYEE_PERMISSIONS, migrationMissing: false };
  }
  if (!data) {
    return { permissions: DEFAULT_EMPLOYEE_PERMISSIONS, migrationMissing: false };
  }
  return {
    migrationMissing: false,
    permissions: {
      can_view_overview: Boolean(data.can_view_overview),
      can_view_lead_sources: Boolean(data.can_view_lead_sources),
      can_view_products: Boolean(data.can_view_products),
      can_view_banks: Boolean(data.can_view_banks),
      can_view_employees: Boolean(data.can_view_employees),
      can_view_monthly: Boolean(data.can_view_monthly),
      can_view_pending: Boolean(data.can_view_pending),
      can_view_rejections: Boolean(data.can_view_rejections),
      can_view_commissions: Boolean(data.can_view_commissions),
      can_view_cac: Boolean(data.can_view_cac),
      can_view_funnel: Boolean(data.can_view_funnel),
      can_view_branches: Boolean(data.can_view_branches),
      can_view_sub_dsas: Boolean(data.can_view_sub_dsas),
      can_export: Boolean(data.can_export),
    },
  };
}

function isMissingColumnOrTable(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    isMissingRpcError(err) ||
    err.code === '42703' ||
    /column .* does not exist|relation .* does not exist|schema cache/i.test(err.message || '')
  );
}

export async function loadAnalyticsPayload(
  session: SessionUser & { sb_at: string },
  filters: AnalyticsFilters
): Promise<{ data?: AnalyticsResponse; error?: string; status?: number }> {
  const sb = createUserSupabase(session.sb_at);
  if (!sb) return { error: 'Database not configured.', status: 503 };

  const adminCaller = isAdmin(session as unknown as Parameters<typeof isAdmin>[0]);
  const { permissions, migrationMissing: permMissing } = await getEffectivePermissions(sb, session);

  // Enforce strict employee scoping on server-side queries
  const effectiveFilters: AnalyticsFilters = adminCaller
    ? filters
    : { ...filters, employee: session.team_member_id || '__none__' };

  // Fetch core tables using safe column selections (no mobile/email/PAN in analytics!)
  let leadsQuery = sb
    .from('leads')
    .select('id, customer_name, lead_source, loan_category, required_loan_amount, assigned_to, status, city, is_archived, created_at, updated_at, branch_id, sub_dsa_id, contacted_at, qualified_at, documents_collected_at')
    .eq('is_archived', false)
    .limit(5000);

  let appsQuery = sb
    .from('loan_applications')
    .select('id, lead_id, bank_name, product_name, application_status, applied_amount, approved_amount, interest_rate, rejection_reason, rejection_reason_id, disbursement_status, branch_id, sub_dsa_id, sanctioned_at, disbursed_at, rejected_at, next_action, notes, created_at, updated_at')
    .limit(5000);

  let commQuery = sb
    .from('commission_records')
    .select('id, loan_application_id, salesperson_id, disbursed_amount, commission_pct, expected_commission, approved_commission, received_commission, bank_payout_amount, paid_commission, disputed_amount, status, payment_date, bank_received_date, bank_reference, reconciliation_notes, notes, created_at')
    .limit(5000);

  let membersQuery = sb
    .from('team_members')
    .select('id, name, employee_id, login_id, role, branch_id, monthly_target_amount, commission_pct, is_active')
    .order('name');

  if (!adminCaller) {
    if (session.team_member_id) {
      leadsQuery = leadsQuery.eq('assigned_to', session.team_member_id);
      commQuery = commQuery.eq('salesperson_id', session.team_member_id);
      membersQuery = membersQuery.eq('id', session.team_member_id);
    } else {
      leadsQuery = leadsQuery.eq('assigned_to', '00000000-0000-0000-0000-000000000000');
      commQuery = commQuery.eq('salesperson_id', '00000000-0000-0000-0000-000000000000');
      membersQuery = membersQuery.eq('id', '00000000-0000-0000-0000-000000000000');
    }
  }

  let [leadsRes, appsRes, commRes, membersRes] = await Promise.all([
    leadsQuery,
    appsQuery,
    commQuery,
    membersQuery,
  ]);

  let migrationRequired = permMissing;

  // Fallback if additive columns from the new analytics migration haven't been added yet
  if (isMissingColumnOrTable(leadsRes.error)) {
    migrationRequired = true;
    let q = sb
      .from('leads')
      .select('id, customer_name, lead_source, loan_category, required_loan_amount, assigned_to, status, city, is_archived, created_at, updated_at')
      .eq('is_archived', false)
      .limit(5000);
    if (!adminCaller) q = q.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    leadsRes = (await q) as unknown as typeof leadsRes;
  }
  if (isMissingColumnOrTable(appsRes.error)) {
    migrationRequired = true;
    appsRes = (await sb
      .from('loan_applications')
      .select('id, lead_id, bank_name, product_name, application_status, applied_amount, approved_amount, interest_rate, rejection_reason, disbursement_status, notes, created_at, updated_at')
      .limit(5000)) as unknown as typeof appsRes;
  }
  if (isMissingColumnOrTable(commRes.error)) {
    migrationRequired = true;
    let q = sb
      .from('commission_records')
      .select('id, loan_application_id, salesperson_id, disbursed_amount, commission_pct, expected_commission, approved_commission, paid_commission, status, notes, created_at')
      .limit(5000);
    if (!adminCaller) q = q.eq('salesperson_id', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    commRes = (await q) as unknown as typeof commRes;
  }
  if (isMissingColumnOrTable(membersRes.error)) {
    migrationRequired = true;
    let q = sb
      .from('team_members')
      .select('id, name, employee_id, login_id, role, monthly_target_amount, commission_pct, is_active')
      .order('name');
    if (!adminCaller) q = q.eq('id', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    membersRes = (await q) as unknown as typeof membersRes;
  }

  const [callsRes, docsRes, branchesRes, reasonsRes, expensesRes, subDsasRes, subDsaTxsRes] = await Promise.all([
    sb.from('call_logs').select('id, lead_id, call_date, outcome').limit(10000),
    sb.from('customer_documents').select('id, lead_id, created_at').limit(10000),
    sb.from('branches').select('*').order('name'),
    sb.from('rejection_reasons').select('*').order('sort_order'),
    adminCaller || permissions.can_view_cac || permissions.can_view_lead_sources
      ? sb.from('marketing_expenses').select('*').order('expense_month', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    adminCaller || permissions.can_view_sub_dsas
      ? sb.from('sub_dsas').select('*').order('name')
      : Promise.resolve({ data: [], error: null }),
    adminCaller || permissions.can_view_sub_dsas
      ? sb.from('sub_dsa_transactions').select('*').order('transaction_date', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (
    isMissingColumnOrTable(branchesRes.error) ||
    isMissingColumnOrTable(reasonsRes.error) ||
    isMissingColumnOrTable(expensesRes.error) ||
    isMissingColumnOrTable(subDsasRes.error) ||
    isMissingColumnOrTable(subDsaTxsRes.error)
  ) {
    migrationRequired = true;
  }

  const leads = (leadsRes.data || []) as RawLead[];
  const allowedLeadIds = new Set(leads.map((l) => l.id));
  const apps = ((appsRes.data || []) as RawApplication[]).filter((a) => adminCaller || allowedLeadIds.has(a.lead_id));
  const calls = ((callsRes.data || []) as RawCall[]).filter((c) => adminCaller || allowedLeadIds.has(c.lead_id));
  const docs = ((docsRes.data || []) as RawDoc[]).filter((d) => adminCaller || allowedLeadIds.has(d.lead_id));
  const commissions = (commRes.data || []) as RawCommission[];
  const members = (membersRes.data || []) as RawMember[];
  const branches = (!branchesRes.error ? branchesRes.data || [] : []) as BranchRow[];
  const rejectionReasons = (!reasonsRes.error ? reasonsRes.data || [] : []) as RejectionReasonRow[];
  const expenses = (!expensesRes.error ? expensesRes.data || [] : []) as MarketingExpenseRow[];
  const subDsas = (!subDsasRes.error ? subDsasRes.data || [] : []) as SubDsaRow[];
  const subDsaTxs = (!subDsaTxsRes.error ? subDsaTxsRes.data || [] : []) as SubDsaTransactionRow[];

  const computed = computeAnalytics({
    filters: effectiveFilters,
    range: { from: effectiveFilters.from, to: effectiveFilters.to },
    leads,
    apps,
    members,
    calls,
    docs,
    commissions,
    branches,
    rejectionReasons,
    expenses,
    subDsas,
    subDsaTxs,
  });

  // Hide unauthorized sensitive financial sections at the server boundary
  const showSensitive = adminCaller;
  return {
    data: {
      role: session.role,
      is_admin: adminCaller,
      permissions,
      analytics_migration_required: migrationRequired,
      range: { from: effectiveFilters.from, to: effectiveFilters.to, preset: effectiveFilters.preset },
      filter_options: computed.filter_options,
      overview: permissions.can_view_overview
        ? showSensitive
          ? computed.overview
          : {
              ...computed.overview,
              total_business_revenue: 0,
              total_commission: permissions.can_view_commissions ? computed.overview.total_commission : 0,
            }
        : null,
      lead_sources: permissions.can_view_lead_sources
        ? computed.lead_sources.map((row) =>
            permissions.can_view_cac || adminCaller ? row : { ...row, expense: 0, cac: null }
          )
        : null,
      products: permissions.can_view_products
        ? computed.products.map((row) =>
            showSensitive ? row : { ...row, revenue: 0 }
          )
        : null,
      banks: permissions.can_view_banks ? computed.banks : null,
      employees: permissions.can_view_employees
        ? computed.employees
        : adminCaller
        ? computed.employees
        : computed.employees.filter((e) => e.id === session.team_member_id),
      monthly: permissions.can_view_monthly ? computed.monthly : null,
      pending: permissions.can_view_pending ? computed.pending : null,
      rejections: permissions.can_view_rejections ? computed.rejections : null,
      commissions: permissions.can_view_commissions || adminCaller ? computed.commissions : null,
      cac: permissions.can_view_cac || adminCaller ? computed.cac : null,
      funnel: permissions.can_view_funnel ? computed.funnel : null,
      branches: permissions.can_view_branches || adminCaller ? computed.branches : null,
      sub_dsas: permissions.can_view_sub_dsas || adminCaller ? computed.sub_dsas : null,
      drilldown_records: computed.drilldown_records,
    },
  };
}
