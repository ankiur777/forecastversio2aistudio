import { NextResponse } from 'next/server';
import {
  calculateEmployeePayoutFromRules,
  calculateExpectedCommission,
  COMMISSION_PIPELINE_STATUSES,
  matchCommissionAgreement,
  type CommissionAgreement,
  type EmployeeCommissionRule,
} from '@/lib/commission-math';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = new Set<string>([...COMMISSION_PIPELINE_STATUSES, 'Paid', 'Cancelled']);

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42703' || err.code === '42P01' || err.code === 'PGRST205' || /column .* does not exist/i.test(err.message || '');
}

type CommissionRecordRow = {
  id: string;
  loan_application_id: string;
  salesperson_id: string | null;
  partner_name?: string | null;
  loan_category?: string | null;
  disbursement_date?: string | null;
  disbursed_amount: number;
  commission_pct: number;
  expected_commission: number;
  claimed_commission?: number;
  approved_commission: number | null;
  received_commission?: number;
  paid_commission: number;
  tds_deducted?: number;
  other_deductions?: number;
  net_commission?: number;
  disputed_amount?: number;
  incentive_amount?: number;
  employee_commission_payable?: number;
  employee_commission_paid?: number;
  status: string;
  bank_reference?: string | null;
  bank_received_date?: string | null;
  payment_date?: string | null;
  reconciliation_notes?: string | null;
  payout_remarks?: string | null;
  notes?: string | null;
  created_at: string;
  loan_applications?: {
    id: string;
    bank_name: string;
    product_name: string;
    approved_amount: number;
    application_status: string;
    disbursement_date?: string | null;
    lead_id: string;
    leads?: { customer_name: string; loan_category: string } | Array<{ customer_name: string; loan_category: string }> | null;
  } | null;
  team_members?: { id: string; name: string; employee_id: string; role?: string; commission_pct: number } | null;
};

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const adminCaller = isAdmin(auth.session);
  const url = new URL(req.url);
  const partnerFilter = url.searchParams.get('partner')?.trim().toLowerCase() || '';
  const employeeFilter = url.searchParams.get('employee_id')?.trim() || '';
  const categoryFilter = url.searchParams.get('category')?.trim().toLowerCase() || '';
  const statusFilter = url.searchParams.get('status')?.trim() || '';
  const fromDate = url.searchParams.get('from')?.trim() || '';
  const toDate = url.searchParams.get('to')?.trim() || '';

  let commQuery = sb
    .from('commission_records')
    .select(
      '*, loan_applications(id, bank_name, product_name, approved_amount, application_status, disbursement_date, lead_id, leads(customer_name, loan_category)), team_members(id, name, employee_id, role, commission_pct)'
    )
    .order('created_at', { ascending: false });

  if (!adminCaller) {
    if (!auth.session.team_member_id) {
      return NextResponse.json({
        records: [],
        members: [],
        unlinked_disbursements: [],
        summary: {
          total_expected: 0,
          total_approved: 0,
          total_received: 0,
          total_pending: 0,
          total_tds: 0,
          total_disputed: 0,
          total_employee_payable: 0,
          total_employee_paid: 0,
          disbursed_volume: 0,
        },
        lender_breakdown: [],
        monthly_trend: [],
      });
    }
    commQuery = commQuery.eq('salesperson_id', auth.session.team_member_id);
  }

  const [commRes, membersRes, disbursedRes] = await Promise.all([
    commQuery,
    adminCaller
      ? sb
          .from('team_members')
          .select('id, name, employee_id, login_id, role, commission_pct, is_active')
          .neq('role', 'Super Admin')
          .order('name')
      : Promise.resolve({ data: [], error: null }),
    adminCaller
      ? sb
          .from('loan_applications')
          .select('id, bank_name, product_name, approved_amount, disbursement_date, lead_id, leads(customer_name, assigned_to, loan_category)')
          .eq('application_status', 'Disbursed')
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (commRes.error) return NextResponse.json({ error: commRes.error.message }, { status: 400 });

  let records = (commRes.data || []) as unknown as CommissionRecordRow[];

  // Apply query filters
  if (partnerFilter) {
    records = records.filter((r) => {
      const p = (r.partner_name || r.loan_applications?.bank_name || '').toLowerCase();
      return p.includes(partnerFilter);
    });
  }
  if (employeeFilter && adminCaller) {
    records = records.filter((r) => r.salesperson_id === employeeFilter);
  }
  if (categoryFilter) {
    records = records.filter((r) => {
      const lead = Array.isArray(r.loan_applications?.leads) ? r.loan_applications?.leads[0] : r.loan_applications?.leads;
      const cat = (r.loan_category || lead?.loan_category || r.loan_applications?.product_name || '').toLowerCase();
      return cat.includes(categoryFilter);
    });
  }
  if (statusFilter) {
    records = records.filter((r) => r.status === statusFilter);
  }
  if (fromDate) {
    records = records.filter((r) => {
      const d = (r.disbursement_date || r.loan_applications?.disbursement_date || r.created_at || '').slice(0, 10);
      return d >= fromDate;
    });
  }
  if (toDate) {
    records = records.filter((r) => {
      const d = (r.disbursement_date || r.loan_applications?.disbursement_date || r.created_at || '').slice(0, 10);
      return d <= toDate;
    });
  }

  const allLinkedIds = new Set(((commRes.data || []) as Array<{ loan_application_id: string }>).map((r) => r.loan_application_id));
  const unlinkedDisbursements = (disbursedRes.data || []).filter((app: { id: string }) => !allLinkedIds.has(app.id));

  // Dashboard KPIs & aggregations
  let totalExpected = 0;
  let totalApproved = 0;
  let totalReceived = 0;
  let totalTds = 0;
  let totalDisputed = 0;
  let totalEmpPayable = 0;
  let totalEmpPaid = 0;
  let disbursedVolume = 0;

  const lenderMap = new Map<string, { lender: string; cases: number; expected: number; received: number; pending: number }>();
  const monthlyMap = new Map<string, { month: string; expected: number; received: number; cases: number }>();

  for (const r of records) {
    const expected = Number(r.expected_commission || 0);
    const approved = Number(r.approved_commission || 0);
    const received = Number(r.received_commission ?? r.paid_commission ?? 0);
    const tds = Number(r.tds_deducted || 0);
    const disputed = Number(r.disputed_amount || 0);
    const empPayable = Number(r.employee_commission_payable || 0);
    const empPaid = Number(r.employee_commission_paid || 0);

    disbursedVolume += Number(r.disbursed_amount || 0);
    totalExpected += expected;
    totalApproved += approved;
    totalReceived += received;
    totalTds += tds;
    totalDisputed += disputed;
    totalEmpPayable += empPayable;
    totalEmpPaid += empPaid;

    const lender = r.partner_name || r.loan_applications?.bank_name || 'Unknown';
    const lm = lenderMap.get(lender) || { lender, cases: 0, expected: 0, received: 0, pending: 0 };
    lm.cases += 1;
    lm.expected += expected;
    lm.received += received;
    lm.pending += Math.max(0, expected - received - tds);
    lenderMap.set(lender, lm);

    const month = (r.disbursement_date || r.loan_applications?.disbursement_date || r.created_at || '').slice(0, 7) || 'Unknown';
    const mm = monthlyMap.get(month) || { month, expected: 0, received: 0, cases: 0 };
    mm.expected += expected;
    mm.received += received;
    mm.cases += 1;
    monthlyMap.set(month, mm);
  }

  return NextResponse.json({
    records,
    members: membersRes.data || [],
    unlinked_disbursements: unlinkedDisbursements,
    summary: {
      total_expected: Math.round(totalExpected * 100) / 100,
      total_approved: Math.round(totalApproved * 100) / 100,
      total_received: Math.round(totalReceived * 100) / 100,
      total_pending: Math.round(Math.max(0, totalExpected - totalReceived - totalTds) * 100) / 100,
      total_tds: Math.round(totalTds * 100) / 100,
      total_disputed: Math.round(totalDisputed * 100) / 100,
      total_employee_payable: Math.round(totalEmpPayable * 100) / 100,
      total_employee_paid: Math.round(totalEmpPaid * 100) / 100,
      disbursed_volume: Math.round(disbursedVolume * 100) / 100,
    },
    lender_breakdown: Array.from(lenderMap.values()).sort((a, b) => b.expected - a.expected),
    monthly_trend: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12),
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    action?: 'sync_disbursements' | 'update_rate';
    team_member_id?: string;
    commission_pct?: number;
  } | null;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body?.action === 'update_rate') {
    if (!body.team_member_id) return NextResponse.json({ error: 'team_member_id required.' }, { status: 400 });
    const pct = Math.max(0, Math.min(20, Number(body.commission_pct) || 0));
    const { error } = await sb.from('team_members').update({ commission_pct: pct }).eq('id', body.team_member_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await sb.from('audit_logs').insert({
      actor_user_id: auth.session.uid,
      actor_login_id: auth.session.login_id,
      action: 'Employee Default Commission Rate Updated',
      entity: 'team_members',
      entity_id: body.team_member_id,
      details: { commission_pct: pct },
    });
    return NextResponse.json({ ok: true });
  }

  // Strictly sync ONLY actual Disbursed loan applications (never sanctioned-only!)
  const [appsRes, existingRes, membersRes, agrRes, rulesRes] = await Promise.all([
    sb
      .from('loan_applications')
      .select('id, bank_name, product_name, approved_amount, disbursement_date, leads(assigned_to, loan_category)')
      .eq('application_status', 'Disbursed'),
    sb.from('commission_records').select('loan_application_id'),
    sb.from('team_members').select('id, role, commission_pct'),
    sb.from('commission_agreements').select('*').eq('is_active', true),
    sb.from('employee_commission_rules').select('*').eq('is_active', true),
  ]);

  const existingIds = new Set(
    (existingRes.data || []).map((r: { loan_application_id: string }) => r.loan_application_id)
  );
  const memberMap = new Map(
    (membersRes.data || []).map((m: { id: string; role: string; commission_pct: number }) => [
      m.id,
      { role: m.role, commission_pct: Number(m.commission_pct || 0) },
    ])
  );
  const agreements = (agrRes.error ? [] : agrRes.data || []) as CommissionAgreement[];
  const empRules = (rulesRes.error ? [] : rulesRes.data || []) as EmployeeCommissionRule[];

  let created = 0;
  for (const app of (appsRes.data || []) as Array<{
    id: string;
    bank_name: string;
    product_name: string | null;
    approved_amount: number | null;
    disbursement_date: string | null;
    leads: { assigned_to: string | null; loan_category: string } | Array<{ assigned_to: string | null; loan_category: string }> | null;
  }>) {
    if (existingIds.has(app.id)) continue;
    const leadObj = Array.isArray(app.leads) ? app.leads[0] : app.leads;
    const salespersonId = leadObj?.assigned_to || null;
    const member = salespersonId ? memberMap.get(salespersonId) : undefined;
    const loanCategory = leadObj?.loan_category || app.product_name || 'Other';
    const disbursedAmount = Number(app.approved_amount || 0);

    const matchedAgr = matchCommissionAgreement(agreements, app.bank_name || '', loanCategory, app.disbursement_date);
    const calc = calculateExpectedCommission(disbursedAmount, matchedAgr, member?.commission_pct || 0);
    const empCalc = calculateEmployeePayoutFromRules(calc.netCommission, empRules, {
      teamMemberId: salespersonId,
      role: member?.role || null,
      loanCategory,
    });

    const extendedRow = {
      loan_application_id: app.id,
      salesperson_id: salespersonId,
      partner_name: app.bank_name || null,
      agreement_id: matchedAgr?.id || null,
      loan_category: loanCategory,
      disbursement_date: app.disbursement_date || null,
      disbursed_amount: disbursedAmount,
      commission_pct: calc.effectiveRatePct,
      expected_commission: calc.gross,
      tds_deducted: calc.tdsAmount,
      other_deductions: calc.otherDeductions,
      net_commission: calc.netCommission,
      incentive_amount: empCalc.incentive,
      employee_commission_payable: empCalc.payable,
      paid_commission: 0,
      status: matchedAgr ? 'Disbursement Confirmed' : 'Expected',
    };

    let ins = await sb.from('commission_records').insert(extendedRow);
    if (ins.error && isMissingColumnError(ins.error)) {
      ins = await sb.from('commission_records').insert({
        loan_application_id: app.id,
        salesperson_id: salespersonId,
        disbursed_amount: disbursedAmount,
        commission_pct: calc.effectiveRatePct,
        expected_commission: calc.gross,
        paid_commission: 0,
        status: 'Expected',
      });
    }
    if (!ins.error) created++;
  }

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Disbursed Commissions Synced',
    entity: 'commission_records',
    details: { created },
  });

  return NextResponse.json({ ok: true, created });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body?.id || typeof body.id !== 'string') {
    return NextResponse.json({ error: 'Commission record id required.' }, { status: 400 });
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const existingRes = await sb.from('commission_records').select('disbursed_amount, expected_commission, tds_deducted, other_deductions').eq('id', body.id).maybeSingle();
  const disbursed = Number(existingRes.data?.disbursed_amount || 0);

  const nowIso = new Date().toISOString();
  const updates: Record<string, unknown> = { updated_at: nowIso };
  if (body.commission_pct !== undefined) {
    const pct = Math.max(0, Math.min(100, Number(body.commission_pct) || 0));
    updates.commission_pct = pct;
    updates.expected_commission = Math.round(((disbursed * pct) / 100) * 100) / 100;
  }
  if (body.expected_commission !== undefined) {
    updates.expected_commission = Math.max(0, Number(body.expected_commission) || 0);
  }
  if (body.claimed_commission !== undefined) {
    updates.claimed_commission = Math.max(0, Number(body.claimed_commission) || 0);
  }
  if (body.approved_commission !== undefined) {
    updates.approved_commission = body.approved_commission === null ? null : Math.max(0, Number(body.approved_commission) || 0);
  }
  if (body.received_commission !== undefined) {
    const rec = Math.max(0, Number(body.received_commission) || 0);
    updates.received_commission = rec;
    updates.paid_commission = rec;
  }
  if (body.paid_commission !== undefined) {
    updates.paid_commission = Math.max(0, Number(body.paid_commission) || 0);
  }
  if (body.tds_deducted !== undefined) {
    updates.tds_deducted = Math.max(0, Number(body.tds_deducted) || 0);
  }
  if (body.other_deductions !== undefined) {
    updates.other_deductions = Math.max(0, Number(body.other_deductions) || 0);
  }
  if (body.disputed_amount !== undefined) {
    updates.disputed_amount = Math.max(0, Number(body.disputed_amount) || 0);
  }
  if (body.incentive_amount !== undefined) {
    updates.incentive_amount = Math.max(0, Number(body.incentive_amount) || 0);
  }
  if (body.employee_commission_payable !== undefined) {
    updates.employee_commission_payable = Math.max(0, Number(body.employee_commission_payable) || 0);
  }
  if (body.employee_commission_paid !== undefined) {
    updates.employee_commission_paid = Math.max(0, Number(body.employee_commission_paid) || 0);
  }
  if (body.partner_name !== undefined) {
    updates.partner_name = body.partner_name ? String(body.partner_name).trim().slice(0, 120) : null;
  }
  if (body.bank_reference !== undefined) {
    updates.bank_reference = body.bank_reference ? String(body.bank_reference).trim().slice(0, 120) : null;
  }
  if (body.bank_received_date !== undefined) {
    updates.bank_received_date = body.bank_received_date || null;
  }
  if (body.payment_date !== undefined) {
    updates.payment_date = body.payment_date || null;
  }
  if (body.reconciliation_notes !== undefined) {
    updates.reconciliation_notes = body.reconciliation_notes ? String(body.reconciliation_notes).trim().slice(0, 1000) : null;
  }
  if (body.payout_remarks !== undefined) {
    updates.payout_remarks = body.payout_remarks ? String(body.payout_remarks).trim().slice(0, 1000) : null;
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes ? String(body.notes).trim().slice(0, 1000) : null;
  }
  if (typeof body.status === 'string' && ALLOWED_STATUSES.has(body.status)) {
    updates.status = body.status;
    updates.status_updated_at = nowIso;
  }

  // Recompute net commission if gross/tds/deductions touched
  if (
    updates.expected_commission !== undefined ||
    updates.tds_deducted !== undefined ||
    updates.other_deductions !== undefined
  ) {
    const gross = Number(updates.expected_commission ?? existingRes.data?.expected_commission ?? 0);
    const tds = Number(updates.tds_deducted ?? existingRes.data?.tds_deducted ?? 0);
    const other = Number(updates.other_deductions ?? existingRes.data?.other_deductions ?? 0);
    updates.net_commission = Math.max(0, Math.round((gross - tds - other) * 100) / 100);
  }

  const { error } = await sb.from('commission_records').update(updates).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Commission Updated',
    entity: 'commission_records',
    entity_id: body.id,
    details: updates,
  });

  return NextResponse.json({ ok: true });
}
