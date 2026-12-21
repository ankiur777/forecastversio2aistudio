import type {
  AnalyticsFilters,
  BankMetric,
  BranchMetric,
  BranchRow,
  CacSummary,
  CommissionReconRow,
  CommissionReconStatus,
  CommissionReconSummary,
  DatePreset,
  DrilldownRecord,
  EmployeeMetric,
  FunnelStage,
  LeadSourceMetric,
  MarketingExpenseRow,
  MonthlyMetric,
  OverviewKPIs,
  PendingApplicationRow,
  ProductMetric,
  RejectionAnalysis,
  RejectionReasonRow,
  SubDsaRow,
  SubDsaSummary,
  SubDsaTransactionRow,
} from './analytics-types';

export type RawLead = {
  id: string;
  customer_name: string;
  lead_source: string | null;
  loan_category: string | null;
  required_loan_amount: number | null;
  assigned_to: string | null;
  status: string;
  city?: string | null;
  branch_id?: string | null;
  sub_dsa_id?: string | null;
  contacted_at?: string | null;
  qualified_at?: string | null;
  documents_collected_at?: string | null;
  is_archived?: boolean;
  created_at: string;
  updated_at?: string | null;
};

export type RawApplication = {
  id: string;
  lead_id: string;
  bank_name: string;
  product_name?: string | null;
  application_status: string;
  applied_amount: number | null;
  approved_amount: number | null;
  interest_rate?: number | null;
  rejection_reason?: string | null;
  rejection_reason_id?: string | null;
  disbursement_status?: string | null;
  branch_id?: string | null;
  sub_dsa_id?: string | null;
  sanctioned_at?: string | null;
  disbursed_at?: string | null;
  rejected_at?: string | null;
  next_action?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at?: string | null;
};

export type RawMember = {
  id: string;
  name: string;
  employee_id?: string | null;
  login_id?: string | null;
  role: string;
  branch_id?: string | null;
  monthly_target_amount?: number | null;
  commission_pct?: number | null;
  is_active?: boolean;
};

export type RawCall = {
  id: string;
  lead_id: string;
  call_date: string;
  outcome: string;
};

export type RawDoc = {
  id: string;
  lead_id: string;
  created_at: string;
};

export type RawCommission = {
  id: string;
  loan_application_id: string;
  salesperson_id: string | null;
  disbursed_amount: number | null;
  commission_pct: number | null;
  expected_commission: number | null;
  approved_commission: number | null;
  received_commission?: number | null;
  bank_payout_amount?: number | null;
  paid_commission: number | null;
  disputed_amount?: number | null;
  status: string;
  payment_date?: string | null;
  bank_received_date?: string | null;
  bank_reference?: string | null;
  reconciliation_notes?: string | null;
  notes?: string | null;
  created_at: string;
};

const STANDARD_LEAD_SOURCES = [
  'Facebook Ads',
  'Instagram Ads',
  'Google Ads',
  'WhatsApp',
  'Website',
  'Referral',
  'Telecalling',
  'Field Sales',
  'Existing Customer',
  'Partner Reference',
  'Other',
];

const STANDARD_LOAN_CATEGORIES = [
  'Home Loan',
  'Personal Loan',
  'Business Loan',
  'Loan Against Property',
  'Mortgage Loan',
];

const QUALIFIED_STATUSES = new Set([
  'Interested',
  'Qualified',
  'Documents Pending',
  'Documents Collected',
  'Application Submitted',
  'Login Completed',
  'Under Bank Processing',
  'Query Raised',
  'Sanctioned',
  'Disbursed',
  'Closed Won',
]);

const CONTACTED_STATUSES = new Set([
  'Contacted',
  'Follow-up',
  'Follow Up',
  'Callback',
  'Not Interested',
  ...Array.from(QUALIFIED_STATUSES),
]);

const INTERESTED_STATUSES = new Set([
  'Interested',
  ...Array.from(QUALIFIED_STATUSES),
]);

const DOC_COLLECTED_STATUSES = new Set([
  'Documents Collected',
  'Application Submitted',
  'Login Completed',
  'Under Bank Processing',
  'Query Raised',
  'Sanctioned',
  'Disbursed',
  'Closed Won',
]);

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveDateRange(preset: DatePreset, customFrom?: string, customTo?: string): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'all') {
    return { from: '2000-01-01', to: '2099-12-31' };
  }
  if (preset === 'custom' && customFrom && customTo && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) && /^\d{4}-\d{2}-\d{2}$/.test(customTo)) {
    return customFrom <= customTo ? { from: customFrom, to: customTo } : { from: customTo, to: customFrom };
  }
  if (preset === 'today') {
    const s = fmtDate(today);
    return { from: s, to: s };
  }
  if (preset === 'week') {
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay());
    return { from: fmtDate(start), to: fmtDate(today) };
  }
  if (preset === 'month') {
    return { from: fmtDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: fmtDate(today) };
  }
  if (preset === 'last_month') {
    const firstLast = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastLast = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: fmtDate(firstLast), to: fmtDate(lastLast) };
  }
  if (preset === 'quarter') {
    const qStartMonth = Math.floor(today.getMonth() / 3) * 3;
    return { from: fmtDate(new Date(today.getFullYear(), qStartMonth, 1)), to: fmtDate(today) };
  }
  if (preset === 'year') {
    return { from: fmtDate(new Date(today.getFullYear(), 0, 1)), to: fmtDate(today) };
  }
  return { from: fmtDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: fmtDate(today) };
}

function inRange(dateStr: string | null | undefined, from: string, to: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= from && d <= to;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return round2((part / total) * 100);
}

function normCategory(raw: string | null | undefined): string {
  const s = (raw || '').trim();
  if (!s) return 'Other';
  const lower = s.toLowerCase();
  if (lower.includes('lap') || lower.includes('against property')) return 'Loan Against Property';
  if (lower.includes('home') || lower.includes('housing')) return 'Home Loan';
  if (lower.includes('personal')) return 'Personal Loan';
  if (lower.includes('business') || lower.includes('msme')) return 'Business Loan';
  if (lower.includes('mortgage')) return 'Mortgage Loan';
  return s;
}

function normSource(raw: string | null | undefined): string {
  const s = (raw || '').trim();
  if (!s) return 'Other';
  const lower = s.toLowerCase();
  if (lower === 'referrals' || lower === 'referral') return 'Referral';
  if (lower === 'existing customers' || lower === 'existing customer') return 'Existing Customer';
  return s;
}

function appEffectiveAmount(a: RawApplication): number {
  return Number(a.approved_amount || a.applied_amount || 0);
}

function appDisbursedAmount(a: RawApplication): number {
  if (a.application_status !== 'Disbursed') return 0;
  return Number(a.approved_amount || a.applied_amount || 0);
}

function appCommissionValue(comm: RawCommission | undefined): number {
  if (!comm) return 0;
  return Number(comm.received_commission || comm.approved_commission || comm.expected_commission || 0);
}

function appRevenueValue(comm: RawCommission | undefined): number {
  if (!comm) return 0;
  return Number(comm.bank_payout_amount || comm.received_commission || comm.approved_commission || comm.expected_commission || 0);
}

export function computeAnalytics(input: {
  filters: AnalyticsFilters;
  range: { from: string; to: string };
  leads: RawLead[];
  apps: RawApplication[];
  members: RawMember[];
  calls: RawCall[];
  docs: RawDoc[];
  commissions: RawCommission[];
  branches: BranchRow[];
  rejectionReasons: RejectionReasonRow[];
  expenses: MarketingExpenseRow[];
  subDsas: SubDsaRow[];
  subDsaTxs: SubDsaTransactionRow[];
}) {
  const { filters, range, members, branches, rejectionReasons, expenses, subDsas, subDsaTxs } = input;
  const activeLeads = input.leads.filter((l) => !l.is_archived);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const branchById = new Map(branches.map((b) => [b.id, b]));
  const reasonById = new Map(rejectionReasons.map((r) => [r.id, r]));
  const commByAppId = new Map(input.commissions.map((c) => [c.loan_application_id, c]));

  const callsByLead = new Map<string, number>();
  for (const c of input.calls) {
    if (!inRange(c.call_date, range.from, range.to)) continue;
    callsByLead.set(c.lead_id, (callsByLead.get(c.lead_id) || 0) + 1);
  }
  const docLeadIds = new Set(input.docs.map((d) => d.lead_id));
  const calledLeadIds = new Set(input.calls.map((c) => c.lead_id));

  // Filter helpers
  const matchLeadFilters = (l: RawLead): boolean => {
    if (filters.employee !== 'All' && l.assigned_to !== filters.employee) return false;
    if (filters.category !== 'All' && normCategory(l.loan_category) !== filters.category) return false;
    if (filters.source !== 'All' && normSource(l.lead_source) !== filters.source) return false;
    if (filters.branch !== 'All' && (l.branch_id || '') !== filters.branch) return false;
    return true;
  };

  const leadByIdAll = new Map(activeLeads.map((l) => [l.id, l]));

  const filteredLeadsAllTime = activeLeads.filter(matchLeadFilters);
  const leadsInRange = filteredLeadsAllTime.filter((l) => inRange(l.created_at, range.from, range.to));

  const appsMatchedAll = input.apps.filter((a) => {
    const lead = leadByIdAll.get(a.lead_id);
    if (!lead) return false;
    if (filters.bank !== 'All' && a.bank_name !== filters.bank) return false;
    if (filters.employee !== 'All' && lead.assigned_to !== filters.employee) return false;
    if (filters.category !== 'All' && normCategory(lead.loan_category) !== filters.category) return false;
    if (filters.source !== 'All' && normSource(lead.lead_source) !== filters.source) return false;
    const effectiveBranch = a.branch_id || lead.branch_id || '';
    if (filters.branch !== 'All' && effectiveBranch !== filters.branch) return false;
    if (filters.status !== 'All' && a.application_status !== filters.status) return false;
    return true;
  });

  // For period-based reporting, include apps created OR disbursed/sanctioned/rejected in range
  const appsInRange = appsMatchedAll.filter((a) => {
    if (inRange(a.created_at, range.from, range.to)) return true;
    if (a.application_status === 'Disbursed' && inRange(a.disbursed_at || a.updated_at || a.created_at, range.from, range.to)) return true;
    if (a.application_status === 'Sanctioned' && inRange(a.sanctioned_at || a.updated_at || a.created_at, range.from, range.to)) return true;
    if (a.application_status === 'Rejected' && inRange(a.rejected_at || a.updated_at || a.created_at, range.from, range.to)) return true;
    return false;
  });

  // Expenses in range (match expense_month YYYY-MM-01 against range YYYY-MM)
  const fromMonth = range.from.slice(0, 7);
  const toMonth = range.to.slice(0, 7);
  const expensesInRange = expenses.filter((e) => {
    const em = (e.expense_month || '').slice(0, 7);
    if (em < fromMonth || em > toMonth) return false;
    if (filters.source !== 'All' && normSource(e.lead_source) !== filters.source) return false;
    return true;
  });

  // 1. Overview KPIs
  const appLeadIdsInRange = new Set(appsInRange.map((a) => a.lead_id));
  const qualifiedLeadsInRange = leadsInRange.filter(
    (l) => QUALIFIED_STATUSES.has(l.status) || Boolean(l.qualified_at) || appLeadIdsInRange.has(l.id)
  );
  const sanctionedApps = appsInRange.filter(
    (a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed'
  );
  const disbursedApps = appsInRange.filter((a) => a.application_status === 'Disbursed');
  const pendingApps = appsMatchedAll.filter(
    (a) => a.application_status !== 'Disbursed' && a.application_status !== 'Rejected'
  );
  const rejectedApps = appsInRange.filter((a) => a.application_status === 'Rejected');

  const totalDisbursedAmount = disbursedApps.reduce((s, a) => s + appDisbursedAmount(a), 0);
  const totalCommission = disbursedApps.reduce((s, a) => s + appCommissionValue(commByAppId.get(a.id)), 0);
  const totalRevenue = disbursedApps.reduce((s, a) => s + appRevenueValue(commByAppId.get(a.id)), 0);

  const overview: OverviewKPIs = {
    total_leads: leadsInRange.length,
    total_qualified_leads: qualifiedLeadsInRange.length,
    total_applications: appsInRange.length,
    total_sanctions: sanctionedApps.length,
    total_disbursements: disbursedApps.length,
    total_disbursement_amount: round2(totalDisbursedAmount),
    total_commission: round2(totalCommission),
    total_business_revenue: round2(totalRevenue),
    pending_applications: pendingApps.length,
    rejected_applications: rejectedApps.length,
  };

  // 2. Lead Source Performance
  const allSources = new Set<string>(STANDARD_LEAD_SOURCES);
  for (const l of leadsInRange) allSources.add(normSource(l.lead_source));
  for (const e of expensesInRange) allSources.add(normSource(e.lead_source));

  const leadSources: LeadSourceMetric[] = Array.from(allSources).map((src) => {
    const sLeads = leadsInRange.filter((l) => normSource(l.lead_source) === src);
    const sLeadIds = new Set(sLeads.map((l) => l.id));
    const sApps = appsInRange.filter((a) => normSource(leadByIdAll.get(a.lead_id)?.lead_source) === src);
    const sQual = sLeads.filter((l) => QUALIFIED_STATUSES.has(l.status) || Boolean(l.qualified_at) || sApps.some((a) => a.lead_id === l.id));
    const sSanc = sApps.filter((a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed');
    const sDisb = sApps.filter((a) => a.application_status === 'Disbursed');
    const acquiredCustomers = new Set(sDisb.map((a) => a.lead_id)).size;
    const exp = expensesInRange
      .filter((e) => normSource(e.lead_source) === src)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    return {
      source: src,
      leads: sLeads.length,
      qualified: sQual.length,
      applications: sApps.length,
      sanctions: sSanc.length,
      disbursements: sDisb.length,
      disbursement_amount: round2(sDisb.reduce((s, a) => s + appDisbursedAmount(a), 0)),
      conversion_rate: pct(acquiredCustomers, sLeadIds.size),
      expense: round2(exp),
      acquired_customers: acquiredCustomers,
      cac: acquiredCustomers > 0 ? round2(exp / acquiredCustomers) : null,
    };
  }).sort((a, b) => b.disbursement_amount - a.disbursement_amount || b.leads - a.leads);

  // 3. Loan Product Performance
  const allCategories = new Set<string>(STANDARD_LOAN_CATEGORIES);
  for (const l of leadsInRange) allCategories.add(normCategory(l.loan_category));
  const products: ProductMetric[] = Array.from(allCategories).map((cat) => {
    const cLeads = leadsInRange.filter((l) => normCategory(l.loan_category) === cat);
    const cApps = appsInRange.filter((a) => normCategory(leadByIdAll.get(a.lead_id)?.loan_category) === cat);
    const cSanc = cApps.filter((a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed');
    const cDisb = cApps.filter((a) => a.application_status === 'Disbursed');
    const disbAmt = cDisb.reduce((s, a) => s + appDisbursedAmount(a), 0);
    const rev = cDisb.reduce((s, a) => s + appRevenueValue(commByAppId.get(a.id)), 0);
    return {
      category: cat,
      leads: cLeads.length,
      applications: cApps.length,
      sanctions: cSanc.length,
      disbursements: cDisb.length,
      disbursement_amount: round2(disbAmt),
      revenue: round2(rev),
      avg_loan_amount: cDisb.length > 0 ? round2(disbAmt / cDisb.length) : 0,
      conversion_rate: pct(cDisb.length, cLeads.length || cApps.length),
    };
  }).sort((a, b) => b.disbursement_amount - a.disbursement_amount || b.applications - a.applications);

  // 4. Bank-Wise Conversion Report
  const bankNames = Array.from(new Set(appsInRange.map((a) => a.bank_name || 'Unspecified')));
  const banks: BankMetric[] = bankNames.map((bankName) => {
    const bApps = appsInRange.filter((a) => (a.bank_name || 'Unspecified') === bankName);
    const underProcess = bApps.filter(
      (a) => a.application_status !== 'Sanctioned' && a.application_status !== 'Disbursed' && a.application_status !== 'Rejected'
    );
    const bSanc = bApps.filter((a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed');
    const bRej = bApps.filter((a) => a.application_status === 'Rejected');
    const bDisb = bApps.filter((a) => a.application_status === 'Disbursed');
    const procDays: number[] = [];
    for (const a of bApps) {
      const endTs = a.disbursed_at || a.sanctioned_at || a.rejected_at;
      if (!endTs || !a.created_at) continue;
      const diff = (new Date(endTs).getTime() - new Date(a.created_at).getTime()) / 864e5;
      if (Number.isFinite(diff) && diff >= 0) procDays.push(diff);
    }
    return {
      bank_name: bankName,
      applications: bApps.length,
      under_process: underProcess.length,
      sanctions: bSanc.length,
      rejections: bRej.length,
      disbursements: bDisb.length,
      sanction_amount: round2(bSanc.reduce((s, a) => s + appEffectiveAmount(a), 0)),
      disbursement_amount: round2(bDisb.reduce((s, a) => s + appDisbursedAmount(a), 0)),
      approval_rate: pct(bSanc.length, bApps.length),
      rejection_rate: pct(bRej.length, bApps.length),
      avg_processing_days: procDays.length > 0 ? round2(procDays.reduce((s, n) => s + n, 0) / procDays.length) : null,
    };
  }).sort((a, b) => b.disbursement_amount - a.disbursement_amount || b.applications - a.applications);

  // 5. Employee-Wise Revenue Report
  const employees: EmployeeMetric[] = members
    .filter((m) => m.role !== 'Super Admin')
    .filter((m) => filters.employee === 'All' || m.id === filters.employee)
    .filter((m) => filters.branch === 'All' || (m.branch_id || '') === filters.branch)
    .map((m) => {
      const mLeads = leadsInRange.filter((l) => l.assigned_to === m.id);
      const mAllLeadIds = new Set(activeLeads.filter((l) => l.assigned_to === m.id).map((l) => l.id));
      let callsMade = 0;
      mAllLeadIds.forEach((lid) => { callsMade += callsByLead.get(lid) || 0; });
      const mApps = appsInRange.filter((a) => leadByIdAll.get(a.lead_id)?.assigned_to === m.id);
      const mQual = mLeads.filter((l) => QUALIFIED_STATUSES.has(l.status) || Boolean(l.qualified_at) || mApps.some((a) => a.lead_id === l.id));
      const mSanc = mApps.filter((a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed');
      const mDisb = mApps.filter((a) => a.application_status === 'Disbursed');
      const disbAmt = mDisb.reduce((s, a) => s + appDisbursedAmount(a), 0);
      const commGen = mDisb.reduce((s, a) => s + appCommissionValue(commByAppId.get(a.id)), 0);
      const revGen = mDisb.reduce((s, a) => s + appRevenueValue(commByAppId.get(a.id)), 0);
      const target = Number(m.monthly_target_amount || 0);
      return {
        id: m.id,
        name: m.name,
        employee_id: m.employee_id || m.login_id || null,
        role: m.role,
        branch_name: m.branch_id ? branchById.get(m.branch_id)?.name || null : null,
        leads_assigned: mLeads.length,
        calls_made: callsMade,
        qualified_leads: mQual.length,
        applications: mApps.length,
        sanctions: mSanc.length,
        disbursements: mDisb.length,
        disbursement_amount: round2(disbAmt),
        commission_generated: round2(commGen),
        revenue_generated: round2(revGen),
        conversion_rate: pct(mDisb.length, mLeads.length),
        monthly_target: target,
        target_achievement_pct: target > 0 ? round2((disbAmt / target) * 100) : 0,
      };
    })
    .sort((a, b) => b.disbursement_amount - a.disbursement_amount || b.leads_assigned - a.leads_assigned);

  // 6. Monthly Disbursement Report (all disbursed apps matching non-date filters for trend, or within range)
  const monthlyMap = new Map<string, MonthlyMetric>();
  const disbursedTrendSource = appsMatchedAll.filter((a) => a.application_status === 'Disbursed');
  for (const a of disbursedTrendSource) {
    const dt = (a.disbursed_at || a.updated_at || a.created_at || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(dt)) continue;
    const year = Number(dt.slice(0, 4));
    const mIdx = Number(dt.slice(5, 7)) - 1;
    let entry = monthlyMap.get(dt);
    if (!entry) {
      entry = {
        month: dt,
        label: `${MONTH_NAMES[mIdx] || dt.slice(5, 7)} ${year}`,
        year,
        disbursement_count: 0,
        disbursement_amount: 0,
        avg_loan_amount: 0,
        revenue: 0,
        commission: 0,
        by_category: {},
        by_bank: {},
        by_employee: {},
      };
      monthlyMap.set(dt, entry);
    }
    const amt = appDisbursedAmount(a);
    const comm = commByAppId.get(a.id);
    const lead = leadByIdAll.get(a.lead_id);
    const cat = normCategory(lead?.loan_category);
    const empName = lead?.assigned_to ? memberById.get(lead.assigned_to)?.name || 'Unassigned' : 'Unassigned';
    entry.disbursement_count += 1;
    entry.disbursement_amount = round2(entry.disbursement_amount + amt);
    entry.commission = round2(entry.commission + appCommissionValue(comm));
    entry.revenue = round2(entry.revenue + appRevenueValue(comm));
    entry.by_category[cat] = round2((entry.by_category[cat] || 0) + amt);
    entry.by_bank[a.bank_name] = round2((entry.by_bank[a.bank_name] || 0) + amt);
    entry.by_employee[empName] = round2((entry.by_employee[empName] || 0) + amt);
  }
  const monthly: MonthlyMetric[] = Array.from(monthlyMap.values())
    .map((m) => ({
      ...m,
      avg_loan_amount: m.disbursement_count > 0 ? round2(m.disbursement_amount / m.disbursement_count) : 0,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // 7. Pending Application Report
  const nowMs = Date.now();
  const pending: PendingApplicationRow[] = pendingApps
    .filter((a) => filters.preset === 'all' || inRange(a.created_at, range.from, range.to))
    .map((a) => {
      const lead = leadByIdAll.get(a.lead_id);
      const createdMs = new Date(a.created_at).getTime();
      const days = Math.max(0, Math.floor((nowMs - createdMs) / 864e5));
      const severity: PendingApplicationRow['severity'] = days >= 15 ? 'critical' : days >= 7 ? 'warning' : 'normal';
      const emp = lead?.assigned_to ? memberById.get(lead.assigned_to)?.name || 'Unassigned' : 'Unassigned';
      return {
        id: a.id,
        lead_id: a.lead_id,
        customer_name: lead?.customer_name || 'Customer',
        loan_category: normCategory(lead?.loan_category),
        bank_name: a.bank_name,
        application_amount: appEffectiveAmount(a),
        application_date: a.created_at.slice(0, 10),
        assigned_salesperson: emp,
        assigned_to_id: lead?.assigned_to || null,
        current_status: a.application_status,
        pending_days: days,
        last_updated_date: (a.updated_at || a.created_at).slice(0, 10),
        next_action: a.next_action || a.notes || 'Follow up with bank',
        severity,
      };
    })
    .sort((a, b) => b.pending_days - a.pending_days);

  // 8. Rejection Analysis (strictly uses recorded reasons — never assumes)
  const rejTotal = rejectedApps.length;
  const byReasonMap = new Map<string, number>();
  const byBankMap = new Map<string, number>();
  const byCatMap = new Map<string, number>();
  const byEmpMap = new Map<string, number>();
  const rejRecords = rejectedApps.map((a) => {
    const lead = leadByIdAll.get(a.lead_id);
    const catalogLabel = a.rejection_reason_id ? reasonById.get(a.rejection_reason_id)?.label : null;
    const rawReason = (catalogLabel || a.rejection_reason || '').trim();
    const reason = rawReason || 'Not Recorded';
    const cat = normCategory(lead?.loan_category);
    const empName = lead?.assigned_to ? memberById.get(lead.assigned_to)?.name || 'Unassigned' : 'Unassigned';
    byReasonMap.set(reason, (byReasonMap.get(reason) || 0) + 1);
    byBankMap.set(a.bank_name, (byBankMap.get(a.bank_name) || 0) + 1);
    byCatMap.set(cat, (byCatMap.get(cat) || 0) + 1);
    byEmpMap.set(empName, (byEmpMap.get(empName) || 0) + 1);
    return {
      id: a.id,
      lead_id: a.lead_id,
      customer_name: lead?.customer_name || 'Customer',
      bank_name: a.bank_name,
      loan_category: cat,
      employee_name: empName,
      reason,
      rejected_date: (a.rejected_at || a.updated_at || a.created_at).slice(0, 10),
    };
  });

  const rejections: RejectionAnalysis = {
    total_rejections: rejTotal,
    by_reason: Array.from(byReasonMap.entries()).map(([reason, count]) => ({ reason, count, pct: pct(count, rejTotal) })).sort((a, b) => b.count - a.count),
    by_bank: Array.from(byBankMap.entries()).map(([bank_name, count]) => ({ bank_name, count, pct: pct(count, rejTotal) })).sort((a, b) => b.count - a.count),
    by_category: Array.from(byCatMap.entries()).map(([category, count]) => ({ category, count, pct: pct(count, rejTotal) })).sort((a, b) => b.count - a.count),
    by_employee: Array.from(byEmpMap.entries()).map(([employee_name, count]) => ({ employee_name, count, pct: pct(count, rejTotal) })).sort((a, b) => b.count - a.count),
    records: rejRecords,
  };

  // 9. Commission Reconciliation
  const appById = new Map(input.apps.map((a) => [a.id, a]));
  const commRows: CommissionReconRow[] = input.commissions
    .filter((c) => {
      const app = appById.get(c.loan_application_id);
      if (!app) return false;
      const lead = leadByIdAll.get(app.lead_id);
      if (filters.bank !== 'All' && app.bank_name !== filters.bank) return false;
      if (filters.employee !== 'All' && c.salesperson_id !== filters.employee) return false;
      if (filters.category !== 'All' && normCategory(lead?.loan_category) !== filters.category) return false;
      if (filters.branch !== 'All' && ((app.branch_id || lead?.branch_id || '') !== filters.branch)) return false;
      if (filters.preset !== 'all' && !inRange(c.payment_date || c.bank_received_date || app.disbursed_at || c.created_at, range.from, range.to)) {
        return false;
      }
      return true;
    })
    .map((c) => {
      const app = appById.get(c.loan_application_id);
      const lead = app ? leadByIdAll.get(app.lead_id) : undefined;
      const emp = c.salesperson_id ? memberById.get(c.salesperson_id)?.name || 'Unassigned' : 'Unassigned';
      const expected = Number(c.expected_commission || 0);
      const approved = Number(c.approved_commission || 0);
      const received = Number(c.received_commission || 0);
      const paid = Number(c.paid_commission || 0);
      const disputed = Number(c.disputed_amount || 0);
      const bankPayout = c.bank_payout_amount !== null && c.bank_payout_amount !== undefined ? Number(c.bank_payout_amount) : null;
      const actualBank = bankPayout !== null ? bankPayout : received;
      return {
        id: c.id,
        loan_application_id: c.loan_application_id,
        employee_name: emp,
        customer_name: lead?.customer_name || 'Customer',
        bank_name: app?.bank_name || 'Unknown Bank',
        loan_category: normCategory(lead?.loan_category),
        disbursed_amount: Number(c.disbursed_amount || app?.approved_amount || 0),
        commission_pct: Number(c.commission_pct || 0),
        expected_commission: round2(expected),
        approved_commission: round2(approved),
        received_commission: round2(received),
        bank_payout_amount: bankPayout,
        paid_commission: round2(paid),
        pending_commission: round2(Math.max(0, expected - paid)),
        disputed_amount: round2(disputed),
        variance: round2(actualBank - expected),
        status: (c.status as CommissionReconStatus) || 'Expected',
        payment_date: c.payment_date || null,
        bank_received_date: c.bank_received_date || null,
        bank_reference: c.bank_reference || null,
        reconciliation_notes: c.reconciliation_notes || c.notes || null,
      };
    });

  const commissions: CommissionReconSummary = {
    expected_total: round2(commRows.reduce((s, r) => s + r.expected_commission, 0)),
    approved_total: round2(commRows.reduce((s, r) => s + r.approved_commission, 0)),
    received_total: round2(commRows.reduce((s, r) => s + r.received_commission, 0)),
    paid_total: round2(commRows.reduce((s, r) => s + r.paid_commission, 0)),
    pending_total: round2(commRows.reduce((s, r) => s + r.pending_commission, 0)),
    disputed_total: round2(commRows.reduce((s, r) => s + r.disputed_amount, 0)),
    variance_total: round2(commRows.reduce((s, r) => s + r.variance, 0)),
    records: commRows,
  };

  // 10. Customer Acquisition Cost (CAC) — NEVER treats leads as acquired customers!
  const totalExpenses = expensesInRange.reduce((s, e) => s + Number(e.amount || 0), 0);
  const newCustomersAcquired = new Set(disbursedApps.map((a) => a.lead_id)).size;
  const byExpTypeMap = new Map<string, number>();
  for (const e of expensesInRange) {
    byExpTypeMap.set(e.expense_type, (byExpTypeMap.get(e.expense_type) || 0) + Number(e.amount || 0));
  }
  const cac: CacSummary = {
    total_expenses: round2(totalExpenses),
    total_leads: leadsInRange.length,
    total_qualified_leads: qualifiedLeadsInRange.length,
    total_disbursements: disbursedApps.length,
    new_customers_acquired: newCustomersAcquired,
    cost_per_lead: leadsInRange.length > 0 ? round2(totalExpenses / leadsInRange.length) : null,
    cost_per_qualified_lead: qualifiedLeadsInRange.length > 0 ? round2(totalExpenses / qualifiedLeadsInRange.length) : null,
    cac: newCustomersAcquired > 0 ? round2(totalExpenses / newCustomersAcquired) : null,
    cost_per_disbursement: disbursedApps.length > 0 ? round2(totalExpenses / disbursedApps.length) : null,
    by_type: Array.from(byExpTypeMap.entries()).map(([expense_type, amount]) => ({ expense_type, amount: round2(amount) })),
    by_source: leadSources.filter((s) => s.expense > 0 || s.leads > 0).map((s) => ({
      lead_source: s.source,
      expense: s.expense,
      leads: s.leads,
      qualified: s.qualified,
      acquired_customers: s.acquired_customers,
      cpl: s.leads > 0 ? round2(s.expense / s.leads) : null,
      cac: s.acquired_customers > 0 ? round2(s.expense / s.acquired_customers) : null,
    })),
    expenses: expensesInRange,
  };

  // 11. Lead-to-Disbursement Conversion Funnel (deduplicated by unique lead_id)
  const appsByLeadId = new Map<string, RawApplication[]>();
  for (const a of appsInRange) {
    const arr = appsByLeadId.get(a.lead_id) || [];
    arr.push(a);
    appsByLeadId.set(a.lead_id, arr);
  }
  const leadSetAll = new Set(leadsInRange.map((l) => l.id));
  const funnelCounts = [
    { stage: 'Leads Generated', count: leadSetAll.size },
    {
      stage: 'Customers Contacted',
      count: leadsInRange.filter((l) => CONTACTED_STATUSES.has(l.status) || Boolean(l.contacted_at) || calledLeadIds.has(l.id) || appsByLeadId.has(l.id)).length,
    },
    {
      stage: 'Interested Customers',
      count: leadsInRange.filter((l) => INTERESTED_STATUSES.has(l.status) || Boolean(l.qualified_at) || appsByLeadId.has(l.id)).length,
    },
    {
      stage: 'Qualified Leads',
      count: qualifiedLeadsInRange.length,
    },
    {
      stage: 'Documents Collected',
      count: leadsInRange.filter((l) => DOC_COLLECTED_STATUSES.has(l.status) || Boolean(l.documents_collected_at) || docLeadIds.has(l.id) || appsByLeadId.has(l.id)).length,
    },
    {
      stage: 'Applications Submitted',
      count: new Set(appsInRange.map((a) => a.lead_id)).size,
    },
    {
      stage: 'Loans Sanctioned',
      count: new Set(sanctionedApps.map((a) => a.lead_id)).size,
    },
    {
      stage: 'Loans Disbursed',
      count: new Set(disbursedApps.map((a) => a.lead_id)).size,
    },
  ];

  const baseCount = funnelCounts[0].count;
  let biggestDropStage: string | null = null;
  let biggestDropCount = 0;
  const stages: FunnelStage[] = funnelCounts.map((st, idx) => {
    const prevCount = idx === 0 ? st.count : funnelCounts[idx - 1].count;
    const dropCount = idx === 0 ? 0 : Math.max(0, prevCount - st.count);
    const dropPct = idx === 0 ? 0 : pct(dropCount, prevCount);
    if (idx > 0 && dropCount > biggestDropCount) {
      biggestDropCount = dropCount;
      biggestDropStage = `${funnelCounts[idx - 1].stage} → ${st.stage}`;
    }
    return {
      stage: st.stage,
      count: st.count,
      stage_conversion_pct: idx === 0 ? (st.count > 0 ? 100 : 0) : pct(st.count, prevCount),
      overall_pct: pct(st.count, baseCount),
      drop_off_count: dropCount,
      drop_off_pct: dropPct,
    };
  });

  // 12. Branch Performance
  const branchMetrics: BranchMetric[] = branches
    .filter((b) => filters.branch === 'All' || b.id === filters.branch)
    .map((b) => {
      const empCount = members.filter((m) => m.branch_id === b.id && m.is_active !== false).length;
      const bLeads = leadsInRange.filter((l) => l.branch_id === b.id);
      const bApps = appsInRange.filter((a) => (a.branch_id || leadByIdAll.get(a.lead_id)?.branch_id) === b.id);
      const bSanc = bApps.filter((a) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed');
      const bDisb = bApps.filter((a) => a.application_status === 'Disbursed');
      const disbAmt = bDisb.reduce((s, a) => s + appDisbursedAmount(a), 0);
      const comm = bDisb.reduce((s, a) => s + appCommissionValue(commByAppId.get(a.id)), 0);
      const rev = bDisb.reduce((s, a) => s + appRevenueValue(commByAppId.get(a.id)), 0);
      return {
        id: b.id,
        name: b.name,
        code: b.code,
        city: b.city,
        state: b.state,
        employee_count: empCount,
        total_leads: bLeads.length,
        applications: bApps.length,
        sanctions: bSanc.length,
        disbursements: bDisb.length,
        disbursement_amount: round2(disbAmt),
        revenue: round2(rev),
        commission: round2(comm),
        conversion_rate: pct(bDisb.length, bLeads.length),
      };
    })
    .sort((a, b) => b.disbursement_amount - a.disbursement_amount || b.total_leads - a.total_leads);

  // 13. Sub-DSA Profitability
  const txsInRange = subDsaTxs.filter((t) => inRange(t.transaction_date, range.from, range.to));
  const byDsa = subDsas.map((d) => {
    const dTxs = txsInRange.filter((t) => t.sub_dsa_id === d.id);
    const applications = dTxs.reduce((s, t) => s + Number(t.applications_count || 0), 0);
    const sanctions = dTxs.reduce((s, t) => s + Number(t.sanctions_count || 0), 0);
    const disbursements = dTxs.reduce((s, t) => s + Number(t.disbursements_count || 0), 0);
    const disbAmt = dTxs.reduce((s, t) => s + Number(t.disbursement_amount || 0), 0);
    const bankComm = dTxs.reduce((s, t) => s + Number(t.bank_commission_received || 0), 0);
    const payable = dTxs.reduce((s, t) => s + Number(t.sub_dsa_commission_payable || 0), 0);
    const other = dTxs.reduce((s, t) => s + Number(t.other_expenses || 0), 0);
    const netProfit = bankComm - payable - other;
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      city: d.city,
      manager_name: d.assigned_manager_id ? memberById.get(d.assigned_manager_id)?.name || 'Unassigned' : 'Unassigned',
      lead_source: d.lead_source,
      applications,
      sanctions,
      disbursements,
      disbursement_amount: round2(disbAmt),
      bank_commission_received: round2(bankComm),
      sub_dsa_commission_payable: round2(payable),
      other_expenses: round2(other),
      net_profit: round2(netProfit),
      profit_margin_pct: bankComm > 0 ? round2((netProfit / bankComm) * 100) : 0,
    };
  }).sort((a, b) => b.net_profit - a.net_profit || b.disbursement_amount - a.disbursement_amount);

  const subTotalBiz = byDsa.reduce((s, d) => s + d.disbursement_amount, 0);
  const subTotalRecv = byDsa.reduce((s, d) => s + d.bank_commission_received, 0);
  const subTotalPay = byDsa.reduce((s, d) => s + d.sub_dsa_commission_payable, 0);
  const subTotalExp = byDsa.reduce((s, d) => s + d.other_expenses, 0);
  const subTotalNet = subTotalRecv - subTotalPay - subTotalExp;

  const subDsaSummary: SubDsaSummary = {
    total_business_generated: round2(subTotalBiz),
    total_commission_received: round2(subTotalRecv),
    total_commission_payable: round2(subTotalPay),
    total_expenses: round2(subTotalExp),
    net_profit: round2(subTotalNet),
    profit_margin_pct: subTotalRecv > 0 ? round2((subTotalNet / subTotalRecv) * 100) : 0,
    by_dsa: byDsa,
    sub_dsas: subDsas,
    transactions: txsInRange,
  };

  // Drill-down records (no sensitive PII like mobile/email/PAN!)
  const drilldownRecords: DrilldownRecord[] = appsInRange.slice(0, 500).map((a) => {
    const lead = leadByIdAll.get(a.lead_id);
    const branchId = a.branch_id || lead?.branch_id || null;
    return {
      id: a.id,
      lead_id: a.lead_id,
      customer_name: lead?.customer_name || 'Customer',
      loan_category: normCategory(lead?.loan_category),
      bank_name: a.bank_name,
      lead_source: normSource(lead?.lead_source),
      employee_name: lead?.assigned_to ? memberById.get(lead.assigned_to)?.name || 'Unassigned' : 'Unassigned',
      branch_name: branchId ? branchById.get(branchId)?.name || 'Unassigned' : 'Unassigned',
      status: a.application_status,
      amount: appEffectiveAmount(a),
      date: (a.disbursed_at || a.sanctioned_at || a.rejected_at || a.created_at).slice(0, 10),
    };
  });

  const filterOptions = {
    banks: Array.from(new Set(input.apps.map((a) => a.bank_name).filter(Boolean))).sort(),
    categories: Array.from(new Set([...STANDARD_LOAN_CATEGORIES, ...activeLeads.map((l) => normCategory(l.loan_category))])).sort(),
    sources: Array.from(new Set([...STANDARD_LEAD_SOURCES, ...activeLeads.map((l) => normSource(l.lead_source))])).sort(),
    statuses: [
      'Application Submitted',
      'Login Completed',
      'Under Bank Processing',
      'Query Raised',
      'Sanctioned',
      'Rejected',
      'Disbursed',
    ],
    employees: members.filter((m) => m.role !== 'Super Admin').map((m) => ({ id: m.id, name: m.name })),
    branches,
    rejection_reasons: rejectionReasons,
  };

  return {
    filter_options: filterOptions,
    overview,
    lead_sources: leadSources,
    products,
    banks,
    employees,
    monthly,
    pending,
    rejections,
    commissions,
    cac,
    funnel: {
      stages,
      overall_conversion_pct: pct(funnelCounts[funnelCounts.length - 1].count, baseCount),
      biggest_drop_stage: biggestDropStage,
      biggest_drop_count: biggestDropCount,
    },
    branches: branchMetrics,
    sub_dsas: subDsaSummary,
    drilldown_records: drilldownRecords,
  };
}
