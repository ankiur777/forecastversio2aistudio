import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_TYPES = new Set(['percentage', 'fixed', 'slab']);
const VALID_SCOPES = new Set(['employee', 'role', 'sub_dsa']);

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [agrRes, ruleRes, lendersRes, membersRes, subDsaRes] = await Promise.all([
    sb.from('commission_agreements').select('*').order('partner_name').order('loan_category'),
    adminCaller
      ? sb.from('employee_commission_rules').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    sb.from('lenders').select('id, bank_name').order('bank_name'),
    adminCaller
      ? sb.from('team_members').select('id, name, employee_id, role').neq('role', 'Super Admin').order('name')
      : Promise.resolve({ data: [], error: null }),
    adminCaller
      ? sb.from('sub_dsas').select('id, name, code').order('name')
      : Promise.resolve({ data: [], error: null }),
  ]);

  const missing =
    agrRes.error?.code === '42P01' ||
    agrRes.error?.code === 'PGRST205' ||
    ruleRes.error?.code === '42P01' ||
    ruleRes.error?.code === 'PGRST205';

  return NextResponse.json({
    agreements: missing ? [] : agrRes.data || [],
    employee_rules: missing ? [] : ruleRes.data || [],
    lenders: lendersRes.data || [],
    members: membersRes.data || [],
    sub_dsas: subDsaRes.data || [],
    migration_pending: missing,
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body.resource === 'employee_rules') {
    const scope = VALID_SCOPES.has(String(body.rule_scope || '')) ? String(body.rule_scope) : 'employee';
    const sharePct = Math.max(0, Math.min(100, Number(body.share_pct) || 0));
    const incentiveFlat = Math.max(0, Number(body.incentive_flat) || 0);
    const payload = {
      rule_scope: scope,
      team_member_id: scope === 'employee' && typeof body.team_member_id === 'string' && UUID_RE.test(body.team_member_id) ? body.team_member_id : null,
      sub_dsa_id: scope === 'sub_dsa' && typeof body.sub_dsa_id === 'string' && UUID_RE.test(body.sub_dsa_id) ? body.sub_dsa_id : null,
      role_name: scope === 'role' && typeof body.role_name === 'string' ? body.role_name.trim().slice(0, 80) : null,
      loan_category: String(body.loan_category || 'All').trim().slice(0, 100),
      share_pct: sharePct,
      incentive_flat: incentiveFlat,
      is_active: body.is_active !== false,
      notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, 500) : null,
    };

    const { data, error } = await sb.from('employee_commission_rules').insert(payload).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await sb.from('audit_logs').insert({
      actor_user_id: session.uid,
      actor_login_id: session.login_id,
      action: 'Employee Commission Rule Created',
      entity: 'employee_commission_rules',
      entity_id: data?.id || null,
      details: payload,
    });
    return NextResponse.json({ ok: true, rule: data });
  }

  const partnerName = String(body.partner_name || '').trim().slice(0, 120);
  const loanCategory = String(body.loan_category || 'All').trim().slice(0, 100);
  const commType = VALID_TYPES.has(String(body.commission_type || '')) ? String(body.commission_type) : 'percentage';

  if (!partnerName) {
    return NextResponse.json({ error: 'Lender or partner name is required.' }, { status: 400 });
  }

  const slabs = Array.isArray(body.slabs)
    ? body.slabs
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          min_amount: Math.max(0, Number(s.min_amount) || 0),
          max_amount: s.max_amount === null || s.max_amount === '' || s.max_amount === undefined ? null : Math.max(0, Number(s.max_amount) || 0),
          rate_pct: Math.max(0, Math.min(100, Number(s.rate_pct) || 0)),
          fixed_amount: Math.max(0, Number(s.fixed_amount) || 0),
        }))
    : [];

  const payload = {
    lender_id: typeof body.lender_id === 'string' && UUID_RE.test(body.lender_id) ? body.lender_id : null,
    partner_name: partnerName,
    loan_category: loanCategory,
    commission_type: commType,
    commission_rate: Math.max(0, Math.min(100, Number(body.commission_rate) || 0)),
    fixed_amount: Math.max(0, Number(body.fixed_amount) || 0),
    slabs,
    min_disbursement: Math.max(0, Number(body.min_disbursement) || 0),
    effective_from: typeof body.effective_from === 'string' && body.effective_from.trim() ? body.effective_from.trim() : null,
    valid_until: typeof body.valid_until === 'string' && body.valid_until.trim() ? body.valid_until.trim() : null,
    tds_pct: Math.max(0, Math.min(50, Number(body.tds_pct) || 0)),
    other_deduction_pct: Math.max(0, Math.min(50, Number(body.other_deduction_pct) || 0)),
    payout_conditions: typeof body.payout_conditions === 'string' && body.payout_conditions.trim() ? body.payout_conditions.trim().slice(0, 1000) : null,
    remarks: typeof body.remarks === 'string' && body.remarks.trim() ? body.remarks.trim().slice(0, 1000) : null,
    is_active: body.is_active !== false,
    created_by: session.login_id,
  };

  const { data, error } = await sb.from('commission_agreements').insert(payload).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Commission Agreement Created',
    entity: 'commission_agreements',
    entity_id: data?.id || null,
    details: { partner_name: partnerName, loan_category: loanCategory, commission_type: commType, commission_rate: payload.commission_rate },
  });

  return NextResponse.json({ ok: true, agreement: data });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid record ID required.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body?.resource === 'employee_rules') {
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.share_pct !== undefined) updates.share_pct = Math.max(0, Math.min(100, Number(body.share_pct) || 0));
    if (body.incentive_flat !== undefined) updates.incentive_flat = Math.max(0, Number(body.incentive_flat) || 0);
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
    if (body.notes !== undefined) updates.notes = body.notes ? String(body.notes).trim().slice(0, 500) : null;

    const { data, error } = await sb.from('employee_commission_rules').update(updates).eq('id', id).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await sb.from('audit_logs').insert({
      actor_user_id: session.uid,
      actor_login_id: session.login_id,
      action: 'Employee Commission Rule Updated',
      entity: 'employee_commission_rules',
      entity_id: id,
      details: updates,
    });
    return NextResponse.json({ ok: true, rule: data });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body?.partner_name) updates.partner_name = String(body.partner_name).trim().slice(0, 120);
  if (body?.loan_category) updates.loan_category = String(body.loan_category).trim().slice(0, 100);
  if (body?.commission_type && VALID_TYPES.has(String(body.commission_type))) updates.commission_type = String(body.commission_type);
  if (body?.commission_rate !== undefined) updates.commission_rate = Math.max(0, Math.min(100, Number(body.commission_rate) || 0));
  if (body?.fixed_amount !== undefined) updates.fixed_amount = Math.max(0, Number(body.fixed_amount) || 0);
  if (body && Array.isArray(body.slabs)) updates.slabs = body.slabs;
  if (body?.min_disbursement !== undefined) updates.min_disbursement = Math.max(0, Number(body.min_disbursement) || 0);
  if (body?.effective_from !== undefined) updates.effective_from = body.effective_from || null;
  if (body?.valid_until !== undefined) updates.valid_until = body.valid_until || null;
  if (body?.tds_pct !== undefined) updates.tds_pct = Math.max(0, Math.min(50, Number(body.tds_pct) || 0));
  if (body?.other_deduction_pct !== undefined) updates.other_deduction_pct = Math.max(0, Math.min(50, Number(body.other_deduction_pct) || 0));
  if (body?.payout_conditions !== undefined) updates.payout_conditions = body.payout_conditions || null;
  if (body?.remarks !== undefined) updates.remarks = body.remarks || null;
  if (body?.is_active !== undefined) updates.is_active = Boolean(body.is_active);

  const { data, error } = await sb.from('commission_agreements').update(updates).eq('id', id).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Commission Agreement Updated',
    entity: 'commission_agreements',
    entity_id: id,
    details: updates,
  });

  return NextResponse.json({ ok: true, agreement: data });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const url = new URL(req.url);
  const id = url.searchParams.get('id')?.trim() || '';
  const resource = url.searchParams.get('resource') || 'agreements';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid record ID required.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const table = resource === 'employee_rules' ? 'employee_commission_rules' : 'commission_agreements';
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: resource === 'employee_rules' ? 'Employee Commission Rule Deleted' : 'Commission Agreement Deleted',
    entity: table,
    entity_id: id,
  });

  return NextResponse.json({ ok: true });
}
