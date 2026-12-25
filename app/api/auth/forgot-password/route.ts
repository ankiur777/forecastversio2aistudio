import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
} from '@/lib/security';
import { createAnonSupabase, isMissingRpcError, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ua = getUserAgent(req);
  const limit = checkRateLimit('auth:forgot_pw', ip, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many reset requests. Please wait before trying again.');
  }

  const body = (await req.json().catch(() => null)) as { identifier?: string } | null;
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim().slice(0, 160) : '';
  if (!identifier) {
    return NextResponse.json({ error: 'Enter your Login ID or registered email address.' }, { status: 400 });
  }

  const supabase = createAnonSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { error } = await supabase.rpc('vf_request_password_reset', {
    p_identifier: identifier,
  });

  if (error && isMissingRpcError(error)) {
    return NextResponse.json(
      { error: 'Database setup is required before password recovery can run.' },
      { status: 503 }
    );
  }

  await logSecurityEvent({
    db: supabase,
    actorEmail: identifier,
    action: 'auth.password_reset_request',
    resourceType: 'app_user',
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
  });

  // Always return a generic message so account existence is never leaked
  return NextResponse.json({
    ok: true,
    message:
      'If an active account matches that Login ID or email, a password reset request has been logged. Contact your Main Admin to receive your one-time recovery link if email delivery is not configured.',
  });
}
