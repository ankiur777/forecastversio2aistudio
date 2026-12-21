import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, isMissingRpcError, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const adminCaller = isAdmin(auth.session);
  let query = sb
    .from('tasks')
    .select('*, team_members(id, name, employee_id, login_id, designation)')
    .order('created_at', { ascending: false });

  if (!adminCaller) {
    if (!auth.session.team_member_id) return NextResponse.json({ tasks: [], members: [] });
    query = query.eq('assigned_to', auth.session.team_member_id);
  }

  const [tasksRes, membersRes] = await Promise.all([
    query,
    adminCaller
      ? sb.from('team_members').select('id, name, employee_id, login_id, is_active').neq('role', 'Super Admin').order('name')
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (tasksRes.error) {
    if (isMissingRpcError(tasksRes.error)) {
      return NextResponse.json({ error: 'Run the SQL migration to create the tasks table.', db_setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: tasksRes.error.message }, { status: 400 });
  }

  return NextResponse.json({
    tasks: tasksRes.data || [],
    members: membersRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    title?: string;
    description?: string;
    assigned_to?: string;
    due_date?: string | null;
    priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
  } | null;

  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (!title || !body?.assigned_to) {
    return NextResponse.json({ error: 'Task title and assigned employee are required.' }, { status: 400 });
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('tasks')
    .insert({
      title,
      description: typeof body.description === 'string' ? body.description.trim() || null : null,
      assigned_to: body.assigned_to,
      assigned_by_login_id: auth.session.login_id,
      due_date: body.due_date || null,
      priority: ['Low', 'Medium', 'High', 'Urgent'].includes(body.priority || '') ? body.priority : 'Medium',
      status: 'Pending',
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ task: data });
}

export async function PATCH(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    title?: string;
    description?: string;
    assigned_to?: string;
    due_date?: string | null;
    priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
    status?: 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  } | null;

  if (!body?.id) return NextResponse.json({ error: 'Task id is required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const adminCaller = isAdmin(auth.session);
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.status && ['Pending', 'In Progress', 'Completed', 'Cancelled'].includes(body.status)) {
    updates.status = body.status;
    updates.completed_at = body.status === 'Completed' ? new Date().toISOString() : null;
  }

  if (adminCaller) {
    if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim();
    if (body.description !== undefined) updates.description = body.description?.trim() || null;
    if (body.assigned_to) updates.assigned_to = body.assigned_to;
    if (body.due_date !== undefined) updates.due_date = body.due_date || null;
    if (body.priority && ['Low', 'Medium', 'High', 'Urgent'].includes(body.priority)) updates.priority = body.priority;
  }

  let query = sb.from('tasks').update(updates).eq('id', body.id);
  if (!adminCaller) {
    query = query.eq('assigned_to', auth.session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }

  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Task id is required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('tasks').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
