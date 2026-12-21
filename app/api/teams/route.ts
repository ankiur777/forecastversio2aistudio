import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [teamsRes, memRes, membersRes] = await Promise.all([
    sb.from('teams').select('*').order('name'),
    sb.from('team_memberships').select('*'),
    sb.from('team_members').select('id, name, employee_id, login_id, role, designation, is_active').order('name'),
  ]);

  if (teamsRes.error) return NextResponse.json({ error: teamsRes.error.message }, { status: 400 });

  return NextResponse.json({
    teams: teamsRes.data || [],
    memberships: memRes.data || [],
    members: membersRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    focus?: string;
    manager_id?: string | null;
    monthly_target_amount?: number;
  } | null;

  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name) return NextResponse.json({ error: 'Team name is required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('teams')
    .insert({
      name,
      focus: typeof body?.focus === 'string' ? body.focus.trim() || null : null,
      manager_id: body?.manager_id || null,
      monthly_target_amount: Number(body?.monthly_target_amount) || 0,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Team Created',
    entity: 'teams',
    entity_id: data.id,
    details: { name },
  });

  return NextResponse.json({ team: data });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    action?: 'update_team' | 'assign_member' | 'remove_member';
    team_id?: string;
    team_member_id?: string;
    name?: string;
    focus?: string | null;
    manager_id?: string | null;
    monthly_target_amount?: number;
    is_active?: boolean;
  } | null;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body?.action === 'assign_member') {
    if (!body.team_id || !body.team_member_id) {
      return NextResponse.json({ error: 'team_id and team_member_id are required.' }, { status: 400 });
    }
    // Transfer employee to this team (remove from previous team first)
    await sb.from('team_memberships').delete().eq('team_member_id', body.team_member_id);
    const { error } = await sb
      .from('team_memberships')
      .insert({ team_id: body.team_id, team_member_id: body.team_member_id });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await sb.from('audit_logs').insert({
      actor_user_id: auth.session.uid,
      actor_login_id: auth.session.login_id,
      action: 'Employee Assigned / Transferred Team',
      entity: 'team_memberships',
      entity_id: body.team_member_id,
      details: { team_id: body.team_id },
    });
    return NextResponse.json({ ok: true });
  }

  if (body?.action === 'remove_member') {
    if (!body.team_id || !body.team_member_id) {
      return NextResponse.json({ error: 'team_id and team_member_id are required.' }, { status: 400 });
    }
    const { error } = await sb
      .from('team_memberships')
      .delete()
      .eq('team_id', body.team_id)
      .eq('team_member_id', body.team_member_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (!body?.team_id) {
    return NextResponse.json({ error: 'team_id is required.' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
  if (body.focus !== undefined) updates.focus = body.focus || null;
  if (body.manager_id !== undefined) updates.manager_id = body.manager_id || null;
  if (body.monthly_target_amount !== undefined) updates.monthly_target_amount = Number(body.monthly_target_amount) || 0;
  if (typeof body.is_active === 'boolean') updates.is_active = body.is_active;

  const { error } = await sb.from('teams').update(updates).eq('id', body.team_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Team Updated',
    entity: 'teams',
    entity_id: body.team_id,
    details: updates,
  });

  return NextResponse.json({ ok: true });
}
