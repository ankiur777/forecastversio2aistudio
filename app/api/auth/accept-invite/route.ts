import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
  safeErrorMessage,
  validateStrongPassword,
} from '@/lib/security';
import { createAnonSupabase, isMissingRpcError, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ua = getUserAgent(req);
  const limit = checkRateLimit('auth:accept_invite', ip, 12, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many attempts. Please wait before trying again.');
  }

  const body = (await req.json().catch(() => null)) as {
    token?: string;
    new_password?: string;
  } | null;

  const token = typeof body?.token === 'string' ? body.token.trim().slice(0, 256) : '';
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : '';

  if (!token) {
    return NextResponse.json({ error: 'Invitation or reset token is missing.' }, { status: 400 });
  }
  const pwCheck = validateStrongPassword(newPassword);
  if (!pwCheck.valid) {
    return NextResponse.json({ error: pwCheck.error }, { status: 400 });
  }

  const supabase = createAnonSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { data, error } = await supabase.rpc('vf_set_password_from_token', {
    p_token: token,
    p_new_password: newPassword,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return NextResponse.json({ error: 'Database setup required.' }, { status: 503 });
    }
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not redeem invitation link.') }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.out_error) {
    await logSecurityEvent({
      db: supabase,
      action: 'auth.accept_invite',
      resourceType: 'invitation',
      result: 'failure',
      ipAddress: ip,
      userAgent: ua,
    });
    return NextResponse.json({ error: row?.out_error || 'Could not redeem link.' }, { status: 400 });
  }

  await logSecurityEvent({
    db: supabase,
    actorEmail: row.out_login_id || null,
    actorRole: row.out_role || null,
    action: 'auth.accept_invite',
    resourceType: 'invitation',
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
  });

  return NextResponse.json({
    ok: true,
    login_id: row.out_login_id,
    role: row.out_role,
  });
}
