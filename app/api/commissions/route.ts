import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const adminCaller = isAdmin(auth.session);

  let commQuery = sb
    .from('commission_records')
    .select('*, loan_applications(id, bank_name, product_name, approved_amount, application_status, lead_id, leads(customer_name, loan_category)), team_members(id, name, employee_id, commission_pct)')
    .order('created_at', { ascending: false });

  if (!adminCaller) {
    if (!auth.session.team_member_id) return NextResponse.json({ records: [], members: [], unlinked_disbursements: [] });
    commQuery = commQuery.eq('salesperson_id', auth.session.team_member_id);
  }

  const [commRes, membersRes, disbursedRes] = await Promise.all([
    commQuery,
    adminCaller
      ? sb.from('team_members').select('id, name, employee_id, login_id, commission_pct, is_active').neq('role', 'Super Admin').order('name')
      : Promise.resolve({ data: [], error: null }),
    adminCaller
      ? sb.from('loan_applications').select('id, bank_name, product_name, approved_amount, lead_id, leads(customer_name, assigned_to, loan_category)').eq('application_status', 'Disbursed')
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (commRes.error) return NextResponse.json({ error: commRes.error.message }, { status: 400 });

  const records = commRes.data || [];
  const linkedAppIds = new Set(records.map((r: { loan_application_id: string }) => r.loan_application_id));
  const unlinkedDisbursements = (disbursedRes.data || []).filter(
    (app: { id: string }) => !linkedAppIds.has(app.id)
  );

  return NextResponse.json({
    records,
    members: membersRes.data || [],
    unlinked_disbursements: unlinkedDisbursements,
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
    return NextResponse.json({ ok: true });
  }

  // Sync commission records from actual disbursed loan applications
  const [appsRes, existingRes, membersRes] = await Promise.all([
    sb.from('loan_applications').select('id, approved_amount, leads(assigned_to)').eq('application_status', 'Disbursed'),
    sb.from('commission_records').select('loan_application_id'),
    sb.from('team_members').select('id, commission_pct'),
  ]);

  const existingIds = new Set((existingRes.data || []).map((r: { loan_application_id: string }) => r.loan_application_id));
  const rateByMember = new Map<string, number>((membersRes.data || []).map((m: { id: string; commission_pct: number }) => [m.id, Number(m.commission_pct || 0)]));

  let created = 0;
  for (const app of (appsRes.data || []) as Array<{ id: string; approved_amount: number | null; leads: { assigned_to: string | null } | { assigned_to: string | null }[] | null }>) {
    if (existingIds.has(app.id)) continue;
    const leadObj = Array.isArray(app.leads) ? app.leads[0] : app.leads;
    const salespersonId = leadObj?.assigned_to || null;
    const pct = salespersonId ? rateByMember.get(salespersonId) || 0 : 0;
    const disbursedAmount = Number(app.approved_amount || 0);
    const expected = Number(((disbursedAmount * pct) / 100).toFixed(2));
    const { error } = await sb.from('commission_records').insert({
      loan_application_id: app.id,
      salesperson_id: salespersonId,
      disbursed_amount: disbursedAmount,
      commission_pct: pct,
      expected_commission: expected,
      paid_commission: 0,
      status: 'Expected',
    });
    if (!error) created++;
  }

  return NextResponse.json({ ok: true, created });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    commission_pct?: number;
    approved_commission?: number | null;
    paid_commission?: number;
    status?: 'Expected' | 'Approved' | 'Paid' | 'Cancelled';
    notes?: string;
  } | null;

  if (!body?.id) return NextResponse.json({ error: 'Commission record id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const existingRes = await sb.from('commission_records').select('disbursed_amount').eq('id', body.id).maybeSingle();
  const disbursed = Number(existingRes.data?.disbursed_amount || 0);

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.commission_pct !== undefined) {
    const pct = Math.max(0, Math.min(20, Number(body.commission_pct) || 0));
    updates.commission_pct = pct;
    updates.expected_commission = Number(((disbursed * pct) / 100).toFixed(2));
  }
  if (body.approved_commission !== undefined) {
    updates.approved_commission = body.approved_commission === null ? null : Math.max(0, Number(body.approved_commission) || 0);
  }
  if (body.paid_commission !== undefined) {
    updates.paid_commission = Math.max(0, Number(body.paid_commission) || 0);
  }
  if (body.status && ['Expected', 'Approved', 'Paid', 'Cancelled'].includes(body.status)) {
    updates.status = body.status;
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes || null;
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
