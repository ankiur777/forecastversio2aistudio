import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const leadId = new URL(req.url).searchParams.get('lead_id')?.trim() || '';
  if (!UUID_RE.test(leadId)) {
    return NextResponse.json({ error: 'Valid lead_id required.' }, { status: 400 });
  }

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  let leadQuery = sb
    .from('leads')
    .select('id, customer_name, mobile, loan_category, required_loan_amount, status, whatsapp_opt_in, whatsapp_opted_out_at')
    .eq('id', leadId);
  if (!adminCaller) {
    leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }
  let leadRes = await leadQuery.maybeSingle();
  if (leadRes.error && leadRes.error.code === '42703') {
    let lq2 = sb
      .from('leads')
      .select('id, customer_name, mobile, loan_category, required_loan_amount, status')
      .eq('id', leadId);
    if (!adminCaller) {
      lq2 = lq2.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    }
    const r2 = await lq2.maybeSingle();
    if (!r2.data) return NextResponse.json({ error: 'Lead not found or not accessible.' }, { status: 404 });
    return NextResponse.json({ messages: [], opt_in: true, migration_pending: true });
  }
  if (!leadRes.data) {
    return NextResponse.json({ error: 'Lead not found or not accessible.' }, { status: 404 });
  }

  const msgRes = await sb
    .from('whatsapp_messages')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (msgRes.error && (msgRes.error.code === '42P01' || msgRes.error.code === 'PGRST205')) {
    return NextResponse.json({ messages: [], opt_in: leadRes.data.whatsapp_opt_in !== false, migration_pending: true });
  }
  if (msgRes.error) return NextResponse.json({ error: msgRes.error.message }, { status: 400 });

  return NextResponse.json({
    messages: msgRes.data || [],
    opt_in: leadRes.data.whatsapp_opt_in !== false,
    opted_out_at: leadRes.data.whatsapp_opted_out_at || null,
    migration_pending: false,
  });
}

export async function PATCH(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const body = (await req.json().catch(() => null)) as { lead_id?: string; whatsapp_opt_in?: boolean } | null;
  const leadId = typeof body?.lead_id === 'string' ? body.lead_id.trim() : '';
  if (!UUID_RE.test(leadId) || typeof body?.whatsapp_opt_in !== 'boolean') {
    return NextResponse.json({ error: 'Valid lead_id and whatsapp_opt_in flag required.' }, { status: 400 });
  }

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  let leadQuery = sb.from('leads').select('id').eq('id', leadId);
  if (!adminCaller) {
    leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }
  const { data: lead } = await leadQuery.maybeSingle();
  if (!lead) return NextResponse.json({ error: 'Lead not found or not accessible.' }, { status: 404 });

  const { error } = await sb
    .from('leads')
    .update({
      whatsapp_opt_in: body.whatsapp_opt_in,
      whatsapp_opted_out_at: body.whatsapp_opt_in ? null : new Date().toISOString(),
    })
    .eq('id', leadId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, opt_in: body.whatsapp_opt_in });
}
