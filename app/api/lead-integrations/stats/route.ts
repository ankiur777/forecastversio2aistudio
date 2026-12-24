import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const url = new URL(req.url);
  const sourceFilter = url.searchParams.get('source')?.trim().toLowerCase() || '';
  const fromDate = url.searchParams.get('from')?.trim() || '';
  const toDate = url.searchParams.get('to')?.trim() || '';

  let leadsQuery = sb
    .from('leads')
    .select('id, lead_source, capture_channel, assigned_to, duplicate_review_required, enquiry_count, created_at')
    .eq('is_archived', false)
    .limit(2000);

  if (!adminCaller && session.team_member_id) {
    leadsQuery = leadsQuery.eq('assigned_to', session.team_member_id);
  }
  if (fromDate) leadsQuery = leadsQuery.gte('created_at', `${fromDate}T00:00:00.000Z`);
  if (toDate) leadsQuery = leadsQuery.lte('created_at', `${toDate}T23:59:59.999Z`);

  const leadsRes = await leadsQuery;
  if (leadsRes.error && leadsRes.error.code === '42703') {
    return NextResponse.json({
      migration_pending: true,
      stats: {
        total_auto: 0, website: 0, facebook: 0, instagram: 0, google: 0,
        whatsapp: 0, partner: 0, unassigned: 0, duplicates: 0, failed_events: 0,
      },
      notifications: [],
    });
  }

  let rows = (leadsRes.data || []) as Array<{
    id: string;
    lead_source: string;
    capture_channel: string | null;
    assigned_to: string | null;
    duplicate_review_required: boolean;
    enquiry_count: number;
  }>;

  if (sourceFilter && sourceFilter !== 'all') {
    rows = rows.filter((r) => (r.lead_source || '').toLowerCase().includes(sourceFilter) || (r.capture_channel || '').toLowerCase().includes(sourceFilter));
  }

  const autoRows = rows.filter((r) => Boolean(r.capture_channel));
  const countMatch = (fn: (r: typeof rows[number]) => boolean) => rows.filter(fn).length;

  const svc = adminCaller ? createServiceSupabase() : null;
  const failedRes = svc
    ? await svc.from('lead_capture_events').select('id', { count: 'exact', head: true }).eq('status', 'failed')
    : { count: 0 };

  const notifRes = await sb
    .from('lead_notifications')
    .select('id, lead_id, notification_type, title, message, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  return NextResponse.json({
    migration_pending: false,
    stats: {
      total_auto: autoRows.length,
      website: countMatch((r) => r.capture_channel === 'website' || r.capture_channel === 'landing_page' || /website|landing/i.test(r.lead_source || '')),
      facebook: countMatch((r) => /facebook/i.test(r.lead_source || '')),
      instagram: countMatch((r) => /instagram/i.test(r.lead_source || '')),
      google: countMatch((r) => r.capture_channel === 'google' || /google/i.test(r.lead_source || '')),
      whatsapp: countMatch((r) => r.capture_channel === 'whatsapp' || /whatsapp/i.test(r.lead_source || '')),
      partner: countMatch((r) => r.capture_channel === 'partner' || /partner|dsa/i.test(r.lead_source || '')),
      unassigned: countMatch((r) => !r.assigned_to),
      duplicates: countMatch((r) => r.duplicate_review_required || Number(r.enquiry_count || 1) > 1),
      failed_events: failedRes.count || 0,
    },
    notifications: notifRes.error ? [] : notifRes.data || [],
  });
}

// Manual lead reassignment with full history & notification (Admin-only)
export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    to_employee_id?: string | null;
    reason?: string;
  } | null;

  if (!body?.lead_id || !UUID_RE.test(body.lead_id)) {
    return NextResponse.json({ error: 'Valid lead_id required.' }, { status: 400 });
  }
  const toId = body.to_employee_id && UUID_RE.test(body.to_employee_id) ? body.to_employee_id : null;

  const svc = createServiceSupabase();
  if (!svc) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const { data: lead } = await svc.from('leads').select('id, customer_name, assigned_to').eq('id', body.lead_id).maybeSingle();
  if (!lead) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });

  await svc.from('leads').update({ assigned_to: toId, updated_at: new Date().toISOString() }).eq('id', body.lead_id);
  await svc.from('lead_assignment_history').insert({
    lead_id: body.lead_id,
    from_employee_id: lead.assigned_to || null,
    to_employee_id: toId,
    assigned_reason: body.reason || 'Manual Admin reassignment',
    assigned_by: session.login_id,
  });
  if (toId) {
    await svc.from('lead_notifications').insert({
      lead_id: body.lead_id,
      recipient_employee_id: toId,
      recipient_role: 'employee',
      notification_type: 'reassigned',
      title: 'Lead reassigned to you',
      message: `${lead.customer_name} was assigned by ${session.name || session.login_id}.`,
    });
  }

  return NextResponse.json({ ok: true });
}
