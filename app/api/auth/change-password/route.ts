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
import {
  createSessionToken,
  createUserSupabase,
  requireAuth,
  setSessionCookie,
  toPublicUser,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const ip = getClientIp(req);
  const ua = getUserAgent(req);
  const limit = checkRateLimit('auth:change_pw', auth.session.uid, 8, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many password change attempts. Please wait and try again.');
  }

  const body = (await req.json().catch(() => null)) as {
    current_password?: string;
    new_password?: string;
  } | null;

  const currentPassword = typeof body?.current_password === 'string' ? body.current_password : '';
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : '';

  if (!currentPassword) {
    return NextResponse.json({ error: 'Current password is required.' }, { status: 400 });
  }
  const pwCheck = validateStrongPassword(newPassword);
  if (!pwCheck.valid) {
    return NextResponse.json({ error: pwCheck.error }, { status: 400 });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json(
      { error: 'New password must be different from your current password.' },
      { status: 400 }
    );
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { data, error } = await sb.rpc('vf_change_my_password_auth', {
    p_current_password: currentPassword,
    p_new_password: newPassword,
  });

  if (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not update password.') }, { status: 400 });
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.out_error) {
    await logSecurityEvent({
      db: sb,
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: 'auth.change_password',
      resourceType: 'app_user',
      resourceId: auth.session.uid,
      result: 'failure',
      ipAddress: ip,
      userAgent: ua,
    });
    return NextResponse.json({ error: row.out_error }, { status: 400 });
  }

  await logSecurityEvent({
    db: sb,
    actorUserId: auth.session.uid,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: 'auth.change_password',
    resourceType: 'app_user',
    resourceId: auth.session.uid,
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
  });

  const updatedUser = {
    ...toPublicUser(auth.session),
    must_change_password: false,
  };
  const newToken = createSessionToken(updatedUser, auth.session.sb_at);
  const res = NextResponse.json({
    ok: true,
    user: updatedUser,
    token: newToken,
    redirect_to: updatedUser.role === 'Super Admin' ? '/management' : '/employee/dashboard',
  });
  setSessionCookie(res, newToken);
  return res;
}
