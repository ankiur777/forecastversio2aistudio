import { NextResponse } from 'next/server';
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

  const body = (await req.json().catch(() => null)) as {
    identifier?: string;
    password?: string;
    portal?: 'admin' | 'employee';
  } | null;

  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const portal = body?.portal === 'admin' ? 'admin' : 'employee';

  if (!identifier || !password) {
    return NextResponse.json({ error: 'Enter your Login ID (or email) and password.' }, { status: 400 });
  }

  const supabase = createAnonSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const ua = req.headers.get('user-agent') || null;

  const lookupRes = await supabase.rpc('vf_login_lookup', { p_identifier: identifier });
  if (lookupRes.error) {
    if (isMissingRpcError(lookupRes.error)) {
      return NextResponse.json(
        {
          error:
            'Run the SQL migration file supabase/migrations/20261221000000_employee_management_complete.sql in your Supabase SQL Editor to enable sign-in.',
          db_setup_required: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Login lookup failed.' }, { status: 500 });
  }

  const account = Array.isArray(lookupRes.data) ? lookupRes.data[0] : lookupRes.data;
  if (!account || !account.email) {
    await supabase.rpc('vf_record_login', {
      p_login_id: identifier,
      p_success: false,
      p_ip: ip,
      p_user_agent: ua,
    });
    return NextResponse.json({ error: 'Invalid login ID, email, or password.' }, { status: 401 });
  }

  if (account.account_status === 'Inactive' || account.account_status === 'Suspended') {
    await supabase.rpc('vf_record_login', {
      p_login_id: account.login_id,
      p_success: false,
      p_ip: ip,
      p_user_agent: ua,
    });
    return NextResponse.json(
      { error: `Your account is ${account.account_status.toLowerCase()}. Contact the Main Admin.` },
      { status: 403 }
    );
  }

  if (portal === 'admin' && account.role !== 'Super Admin') {
    return NextResponse.json(
      { error: 'This portal is for the Main Admin only. Please use Employee Login.' },
      { status: 403 }
    );
  }
  if (portal === 'employee' && account.role === 'Super Admin') {
    return NextResponse.json(
      { error: 'Main Admin accounts should sign in via the Main Admin Login portal.' },
      { status: 403 }
    );
  }

  const signIn = await supabase.auth.signInWithPassword({
    email: account.email,
    password,
  });

  if (signIn.error || !signIn.data.session || !signIn.data.user) {
    await supabase.rpc('vf_record_login', {
      p_login_id: account.login_id,
      p_success: false,
      p_ip: ip,
      p_user_agent: ua,
    });
    return NextResponse.json({ error: 'Invalid login ID, email, or password.' }, { status: 401 });
  }

  await supabase.rpc('vf_record_login', {
    p_login_id: account.login_id,
    p_success: true,
    p_ip: ip,
    p_user_agent: ua,
  });

  const user: SessionUser = {
    uid: account.user_id,
    auth_uid: signIn.data.user.id,
    login_id: account.login_id,
    email: account.email,
    role: account.role as AppRole,
    team_member_id: account.team_member_id || null,
    name: account.name || (account.role === 'Super Admin' ? 'Main Admin' : account.login_id),
    employee_id: account.employee_id || account.login_id,
    designation: account.designation || null,
    department: account.department || null,
    must_change_password: Boolean(account.must_change_password),
  };

  const token = createSessionToken(user, signIn.data.session.access_token);
  const res = NextResponse.json({
    user,
    token,
    redirect_to: user.must_change_password
      ? '/change-password'
      : user.role === 'Super Admin'
      ? '/management'
      : '/employee/dashboard',
  });
  setSessionCookie(res, token);
  return res;
}
