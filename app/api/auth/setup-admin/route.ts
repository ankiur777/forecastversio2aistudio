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
  createAnonSupabase,
  createSessionToken,
  isMissingRpcError,
  setSessionCookie,
  verifyCsrf,
  type AppRole,
  type SessionUser,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ua = getUserAgent(req);
  const limit = checkRateLimit('auth:setup_admin', ip, 8, 60 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many setup attempts. Please wait before trying again.');
  }

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    email?: string;
    mobile?: string;
    password?: string;
  } | null;

  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const mobile = typeof body?.mobile === 'string' ? body.mobile.trim().slice(0, 20) : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Enter a valid full name and email address.' }, { status: 400 });
  }
  const pwCheck = validateStrongPassword(password);
  if (!pwCheck.valid) {
    return NextResponse.json({ error: pwCheck.error }, { status: 400 });
  }

  const supabase = createAnonSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const { data, error } = await supabase.rpc('vf_setup_main_admin', {
    p_name: name,
    p_email: email,
    p_mobile: mobile,
    p_password: password,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return NextResponse.json(
        {
          error:
            'Run the SQL migration file supabase/migrations/20261221000000_employee_management_complete.sql in your Supabase SQL Editor first.',
          db_setup_required: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not initialize Main Admin.') }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.out_error) {
    const msg =
      row?.out_error === 'already-initialized'
        ? 'Main Admin account is already configured. Please sign in.'
        : row?.out_error || 'Could not create Main Admin account.';
    return NextResponse.json({ error: msg }, { status: row?.out_error === 'already-initialized' ? 409 : 400 });
  }

  await logSecurityEvent({
    db: supabase,
    actorEmail: email,
    actorRole: 'Super Admin',
    action: 'auth.setup_main_admin',
    resourceType: 'app_user',
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
  });

  // Automatically sign in the newly initialized Main Admin
  const signIn = await supabase.auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.session || !signIn.data.user) {
    return NextResponse.json({
      initialized: true,
      login_id: row.out_login_id || 'VF-ADMIN-000',
      user: null,
      token: null,
    });
  }

  const lookup = await supabase.rpc('vf_login_lookup', { p_identifier: row.out_login_id || email });
  const profile = Array.isArray(lookup.data) ? lookup.data[0] : lookup.data;

  const user: SessionUser = {
    uid: profile?.user_id || signIn.data.user.id,
    auth_uid: signIn.data.user.id,
    login_id: profile?.login_id || 'VF-ADMIN-000',
    email,
    role: (profile?.role || 'Super Admin') as AppRole,
    team_member_id: profile?.team_member_id || null,
    name: profile?.name || name,
    employee_id: profile?.employee_id || 'VF-ADMIN-000',
    designation: profile?.designation || 'Business Owner',
    department: profile?.department || 'Management',
    must_change_password: false,
  };

  const token = createSessionToken(user, signIn.data.session.access_token);
  const res = NextResponse.json({ initialized: true, login_id: user.login_id, user, token });
  setSessionCookie(res, token);
  return res;
}
