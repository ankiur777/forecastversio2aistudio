import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb.from('branches').select('*').order('name');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ branches: data || [] });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    action?: 'create' | 'assign_employee' | 'assign_lead';
    name?: string;
    code?: string;
    city?: string;
    state?: string;
    address?: string;
    manager_id?: string | null;
    branch_id?: string | null;
    team_member_id?: string;
    lead_id?: string;
  } | null;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body?.action === 'assign_employee') {
    if (!body.team_member_id) return NextResponse.json({ error: 'team_member_id required.' }, { status: 400 });
    const { error } = await sb
      .from('team_members')
      .update({ branch_id: body.branch_id || null })
      .eq('id', body.team_member_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body?.action === 'assign_lead') {
    if (!body.lead_id) return NextResponse.json({ error: 'lead_id required.' }, { status: 400 });
    const { error } = await sb
      .from('leads')
      .update({ branch_id: body.branch_id || null })
      .eq('id', body.lead_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (!body?.name?.trim() || !body?.city?.trim()) {
    return NextResponse.json({ error: 'Branch name and city are required.' }, { status: 400 });
  }

  const { data, error } = await sb
    .from('branches')
    .insert({
      name: body.name.trim(),
      code: body.code?.trim() || null,
      city: body.city.trim(),
      state: body.state?.trim() || null,
      address: body.address?.trim() || null,
      manager_id: body.manager_id || null,
      is_active: true,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ branch: data });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    name?: string;
    code?: string | null;
    city?: string;
    state?: string | null;
    address?: string | null;
    manager_id?: string | null;
    is_active?: boolean;
  } | null;

  if (!body?.id) return NextResponse.json({ error: 'Branch id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.name !== undefined) updates.name = body.name.trim();
  if (body.code !== undefined) updates.code = body.code?.trim() || null;
  if (body.city !== undefined) updates.city = body.city.trim();
  if (body.state !== undefined) updates.state = body.state?.trim() || null;
  if (body.address !== undefined) updates.address = body.address?.trim() || null;
  if (body.manager_id !== undefined) updates.manager_id = body.manager_id || null;
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

  const { error } = await sb.from('branches').update(updates).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Branch id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('branches').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
