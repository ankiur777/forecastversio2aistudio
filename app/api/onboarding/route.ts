import { NextResponse } from 'next/server';
import { createUserSupabase, isMissingRpcError, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data: member } = await sb.from('team_members').select('agency_id').eq('id', auth.session.team_member_id || '00000000-0000-0000-0000-000000000000').maybeSingle();
  if (!member?.agency_id) return NextResponse.json({ agency: null, setup_required: false });

  const { data: agency, error } = await sb.from('agencies').select('*').eq('id', member.agency_id).maybeSingle();
  if (error) return NextResponse.json({ agency: null, setup_required: isMissingRpcError(error) || /does not exist/i.test(error.message || '') });
  return NextResponse.json({ agency, setup_required: false });
}

export async function PATCH(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data: member } = await sb.from('team_members').select('agency_id').eq('id', auth.session.team_member_id || '00000000-0000-0000-0000-000000000000').maybeSingle();
  if (!member?.agency_id) return NextResponse.json({ ok: true, skipped: true });

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.city === 'string') updates.city = body.city.trim() || null;
  if (typeof body?.state === 'string') updates.state = body.state.trim() || null;
  if (typeof body?.gstin === 'string') updates.gstin = body.gstin.trim().toUpperCase() || null;
  if (typeof body?.business_type === 'string') updates.business_type = body.business_type.trim() || 'DSA Agency';
  if (body?.onboarding_step !== undefined) updates.onboarding_step = Math.max(1, Math.min(7, Math.floor(Number(body.onboarding_step) || 1)));
  if (body?.onboarding_completed !== undefined) updates.onboarding_completed = Boolean(body.onboarding_completed);

  const { error } = await sb.from('agencies').update(updates).eq('id', member.agency_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
