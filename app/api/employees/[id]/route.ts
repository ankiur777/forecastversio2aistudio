import { NextResponse } from 'next/server';
import {
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  safeErrorMessage,
  validateStrongPassword,
} from '@/lib/security';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const ip = getClientIp(req);
  const ua = getUserAgent(req);

  const body = (await req.json().catch(() => null)) as {
    action?: 'update' | 'activate' | 'suspend' | 'deactivate' | 'reset_password';
    login_id?: string;
    name?: string;
    phone?: string;
    role?: string;
    designation?: string;
    department?: string;
    reporting_manager_id?: string | null;
    joined_on?: string | null;
    monthly_target_amount?: number;
    daily_call_target?: number;
    commission_pct?: number;
    team_id?: string | null;
    temp_password?: string;
  } | null;

  const action = body?.action || 'update';

  if (action === 'activate' || action === 'suspend' || action === 'deactivate') {
    const loginId = typeof body?.login_id === 'string' ? body.login_id.trim() : '';
    if (!loginId) {
      return NextResponse.json({ error: 'Employee login_id is required.' }, { status: 400 });
    }
    // Guard against self-lockout
    if ((action === 'suspend' || action === 'deactivate') && loginId === auth.session.login_id) {
      return NextResponse.json({ error: 'You cannot deactivate or suspend your own Main Admin account.' }, { status: 400 });
    }
    const { data, error } = await sb.rpc('vf_set_employee_status_auth', {
      p_target_login_id: loginId,
      p_action: action,
    });
    if (error) return NextResponse.json({ error: safeErrorMessage(error, 'Could not update employee status.') }, { status: 400 });
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });

    await logSecurityEvent({
      db: sb,
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: `employee.${action}`,
      resourceType: 'employee',
      resourceId: loginId,
      result: 'success',
      ipAddress: ip,
      userAgent: ua,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === 'reset_password') {
    const loginId = typeof body?.login_id === 'string' ? body.login_id.trim() : '';
    if (!loginId) {
      return NextResponse.json({ error: 'Employee login_id is required.' }, { status: 400 });
    }
    const tempPw = typeof body?.temp_password === 'string' ? body.temp_password : '';
    if (tempPw) {
      const pwCheck = validateStrongPassword(tempPw);
      if (!pwCheck.valid) {
        return NextResponse.json({ error: pwCheck.error }, { status: 400 });
      }
    }
    const { data, error } = await sb.rpc('vf_admin_reset_password_auth', {
      p_target_login_id: loginId,
      p_temp_password: tempPw || null,
    });
    if (error) return NextResponse.json({ error: safeErrorMessage(error, 'Could not reset password.') }, { status: 400 });
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });

    await logSecurityEvent({
      db: sb,
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: 'employee.reset_password',
      resourceType: 'employee',
      resourceId: loginId,
      result: 'success',
      ipAddress: ip,
      userAgent: ua,
    });
    return NextResponse.json({ ok: true, invite_token: row?.out_invite_token || '' });
  }

  // Restrict role changes to valid non-privileged roles and prevent self-role changes
  const nextRole =
    typeof body?.role === 'string' && ['Sales Manager', 'Sales Executive'].includes(body.role)
      ? body.role
      : null;
  if (auth.session.team_member_id && params.id === auth.session.team_member_id && nextRole) {
    return NextResponse.json({ error: 'You cannot change your own role.' }, { status: 400 });
  }

  // Profile update
  const { data, error } = await sb.rpc('vf_update_employee_auth', {
    p_team_member_id: params.id,
    p_name: typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : null,
    p_phone: typeof body?.phone === 'string' ? body.phone.trim().slice(0, 20) : null,
    p_role: nextRole,
    p_designation: typeof body?.designation === 'string' ? body.designation.trim().slice(0, 80) : null,
    p_department: typeof body?.department === 'string' ? body.department.trim().slice(0, 80) : null,
    p_reporting_manager_id: body?.reporting_manager_id || null,
    p_joined_on: body?.joined_on || null,
    p_monthly_target_amount:
      body?.monthly_target_amount !== undefined ? Number(body.monthly_target_amount) || 0 : null,
    p_daily_call_target:
      body?.daily_call_target !== undefined ? Math.max(0, Number(body.daily_call_target) || 50) : null,
    p_commission_pct:
      body?.commission_pct !== undefined
        ? Math.max(0, Math.min(20, Number(body.commission_pct) || 0))
        : null,
  });

  if (error) return NextResponse.json({ error: safeErrorMessage(error, 'Could not update employee profile.') }, { status: 400 });
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });

  // Optional team assignment transfer
  if (body?.team_id !== undefined) {
    await sb.from('team_memberships').delete().eq('team_member_id', params.id);
    if (body.team_id) {
      await sb.from('team_memberships').insert({ team_id: body.team_id, team_member_id: params.id });
    }
  }

  await logSecurityEvent({
    db: sb,
    actorUserId: auth.session.uid,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: nextRole ? 'employee.role_change' : 'employee.update',
    resourceType: 'employee',
    resourceId: params.id,
    result: 'success',
    ipAddress: ip,
    userAgent: ua,
    metadata: nextRole ? { new_role: nextRole } : {},
  });

  return NextResponse.json({ ok: true });
}
