import { NextResponse } from 'next/server';
import { createAnonSupabase, isMissingRpcError, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { identifier?: string } | null;
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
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

  // Always return a generic message so account existence is never leaked
  return NextResponse.json({
    ok: true,
    message:
      'If an active account matches that Login ID or email, a password reset request has been logged. Contact your Main Admin to receive your one-time recovery link if email delivery is not configured.',
  });
}
