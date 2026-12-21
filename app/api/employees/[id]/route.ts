import { NextResponse } from 'next/server';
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
    const { data, error } = await sb.rpc('vf_set_employee_status_auth', {
      p_target_login_id: loginId,
      p_action: action,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'reset_password') {
    const loginId = typeof body?.login_id === 'string' ? body.login_id.trim() : '';
    if (!loginId) {
      return NextResponse.json({ error: 'Employee login_id is required.' }, { status: 400 });
    }
    const tempPw = typeof body?.temp_password === 'string' ? body.temp_password : '';
    if (tempPw && tempPw.length < 8) {
      return NextResponse.json({ error: 'Temporary password must be at least 8 characters.' }, { status: 400 });
    }
    const { data, error } = await sb.rpc('vf_admin_reset_password_auth', {
      p_target_login_id: loginId,
      p_temp_password: tempPw || null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });
    return NextResponse.json({ ok: true, invite_token: row?.out_invite_token || '' });
  }

  // Profile update
  const { data, error } = await sb.rpc('vf_update_employee_auth', {
    p_team_member_id: params.id,
    p_name: typeof body?.name === 'string' ? body.name.trim() : null,
    p_phone: typeof body?.phone === 'string' ? body.phone.trim() : null,
    p_role: typeof body?.role === 'string' ? body.role : null,
    p_designation: typeof body?.designation === 'string' ? body.designation.trim() : null,
    p_department: typeof body?.department === 'string' ? body.department.trim() : null,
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

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.out_error) return NextResponse.json({ error: row.out_error }, { status: 400 });

  // Optional team assignment transfer
  if (body?.team_id !== undefined) {
    await sb.from('team_memberships').delete().eq('team_member_id', params.id);
    if (body.team_id) {
      await sb.from('team_memberships').insert({ team_id: body.team_id, team_member_id: params.id });
    }
  }

  return NextResponse.json({ ok: true });
}
