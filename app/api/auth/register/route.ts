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
  if (!verifyCsrf(req)) return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });

  const ip = getClientIp(req);
  const ua = getUserAgent(req);
  const limit = checkRateLimit('auth:register', ip, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many registration attempts. Please try again later.');
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const agencyName = typeof body?.agency_name === 'string' ? body.agency_name.trim().slice(0, 120) : '';
  const ownerName = typeof body?.owner_name === 'string' ? body.owner_name.trim().slice(0, 120) : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const mobile = typeof body?.mobile === 'string' ? body.mobile.trim().slice(0, 20) : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const businessType = typeof body?.business_type === 'string' ? body.business_type.trim().slice(0, 60) : 'DSA Agency';
  const referralCode = typeof body?.referral_code === 'string' ? body.referral_code.trim().slice(0, 40) : '';
  const planSlug = typeof body?.plan_slug === 'string' ? body.plan_slug.trim().slice(0, 40) : 'professional';

  if (!body?.accepted_terms) return NextResponse.json({ error: 'Please accept the Terms and Privacy Policy to continue.' }, { status: 400 });
  if (!agencyName || !ownerName) return NextResponse.json({ error: 'Agency name and owner name are required.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });

  const pwCheck = validateStrongPassword(password);
  if (!pwCheck.valid) return NextResponse.json({ error: pwCheck.error }, { status: 400 });

  const sb = createAnonSupabase();
  if (!sb) return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });

  const { data, error } = await sb.rpc('vf_register_agency', {
    p_agency_name: agencyName, p_owner_name: ownerName, p_email: email, p_mobile: mobile,
    p_password: password, p_business_type: businessType, p_referral_code: referralCode || null, p_plan_slug: planSlug,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return NextResponse.json({ error: 'Run supabase/migrations/20261221020000_saas_platform_schema.sql in your Supabase SQL Editor to enable agency self-registration.', setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not complete registration.') }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.out_error) return NextResponse.json({ error: row?.out_error || 'Could not register agency.' }, { status: 400 });

  await logSecurityEvent({
    db: sb,
    actorEmail: email,
    actorRole: 'Sales Manager',
    action: 'auth.register_agency',
    resourceType: 'agency',
    resourceId: row.out_agency_id || null,
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
    metadata: { plan_slug: planSlug },
  });

  const signIn = await sb.auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.session || !signIn.data.user) {
    return NextResponse.json({ registered: true, login_id: row.out_login_id, agency_id: row.out_agency_id, redirect_to: '/login' });
  }

  const lookup = await sb.rpc('vf_login_lookup', { p_identifier: row.out_login_id || email });
  const profile = Array.isArray(lookup.data) ? lookup.data[0] : lookup.data;
  const user: SessionUser = {
    uid: profile?.user_id || signIn.data.user.id, auth_uid: signIn.data.user.id,
    login_id: profile?.login_id || row.out_login_id, email,
    role: (profile?.role || 'Sales Manager') as AppRole,
    team_member_id: profile?.team_member_id || null, name: profile?.name || ownerName,
    employee_id: profile?.employee_id || row.out_login_id, designation: profile?.designation || 'Agency Owner',
    department: profile?.department || 'Management', must_change_password: false,
  };
  const token = createSessionToken(user, signIn.data.session.access_token);
  const res = NextResponse.json({ registered: true, login_id: user.login_id, agency_id: row.out_agency_id, user, token, redirect_to: '/onboarding' });
  setSessionCookie(res, token);
  return res;
}
