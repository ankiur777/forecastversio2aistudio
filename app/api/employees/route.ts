import { NextResponse } from 'next/server';
import {
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  safeErrorMessage,
  validateStrongPassword,
} from '@/lib/security';
import { createUserSupabase, isMissingRpcError, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [acctRes, teamRes, memRes, auditRes] = await Promise.all([
    sb.rpc('vf_list_employee_accounts'),
    sb.from('teams').select('id, name, focus, manager_id, monthly_target_amount, is_active').order('name'),
    sb.from('team_memberships').select('id, team_id, team_member_id'),
    sb.from('audit_logs').select('id, actor_login_id, action, entity, entity_id, details, created_at').order('created_at', { ascending: false }).limit(40),
  ]);

  if (acctRes.error) {
    if (isMissingRpcError(acctRes.error)) {
      return NextResponse.json({ error: 'Database setup required.', db_setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  }

  return NextResponse.json({
    employees: acctRes.data || [],
    teams: teamRes.data || [],
    memberships: memRes.data || [],
    audit_logs: auditRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    email?: string;
    phone?: string;
    role?: string;
    designation?: string;
    department?: string;
    team_id?: string | null;
    reporting_manager_id?: string | null;
    joined_on?: string | null;
    monthly_target_amount?: number;
    daily_call_target?: number;
    commission_pct?: number;
    temp_password?: string;
  } | null;

  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Valid full name and email are required.' }, { status: 400 });
  }
  const role = body?.role === 'Sales Manager' ? 'Sales Manager' : 'Sales Executive';
  const tempPassword = typeof body?.temp_password === 'string' ? body.temp_password : '';
  if (tempPassword) {
    const pwCheck = validateStrongPassword(tempPassword);
    if (!pwCheck.valid) {
      return NextResponse.json({ error: pwCheck.error }, { status: 400 });
    }
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb.rpc('vf_create_employee_auth', {
    p_name: name,
    p_email: email,
    p_phone: typeof body?.phone === 'string' ? body.phone.trim().slice(0, 20) : null,
    p_role: role,
    p_designation: typeof body?.designation === 'string' ? body.designation.trim().slice(0, 80) : 'Loan Officer',
    p_department: typeof body?.department === 'string' ? body.department.trim().slice(0, 80) : null,
    p_team_id: body?.team_id || null,
    p_reporting_manager_id: body?.reporting_manager_id || null,
    p_joined_on: body?.joined_on || null,
    p_monthly_target_amount: Number(body?.monthly_target_amount) || 0,
    p_daily_call_target: Math.max(0, Number(body?.daily_call_target) || 50),
    p_commission_pct: Math.max(0, Math.min(20, Number(body?.commission_pct) || 0)),
    p_temp_password: tempPassword || null,
  });

  if (error) {
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not create employee.') }, { status: 400 });
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.out_error) {
    return NextResponse.json({ error: row?.out_error || 'Could not create employee.' }, { status: 400 });
  }

  await logSecurityEvent({
    db: sb,
    actorUserId: auth.session.uid,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: 'employee.create',
    resourceType: 'employee',
    resourceId: row.out_team_member_id || row.out_employee_id || null,
    result: 'success',
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
    metadata: { assigned_role: role, target_login_id: row.out_login_id },
  });

  return NextResponse.json({
    ok: true,
    employee_id: row.out_employee_id,
    login_id: row.out_login_id,
    team_member_id: row.out_team_member_id,
    invite_token: row.out_invite_token,
  });
}
