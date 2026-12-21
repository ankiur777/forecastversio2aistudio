import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb.from('rejection_reasons').select('*').order('sort_order');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ reasons: data || [] });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    label?: string;
    category?: string;
    description?: string;
    sort_order?: number;
  } | null;

  if (!body?.label?.trim()) {
    return NextResponse.json({ error: 'Reason label is required.' }, { status: 400 });
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('rejection_reasons')
    .insert({
      label: body.label.trim(),
      category: body.category?.trim() || 'General',
      description: body.description?.trim() || null,
      sort_order: Number(body.sort_order) || 100,
      is_active: true,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ reason: data });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    label?: string;
    category?: string;
    description?: string | null;
    is_active?: boolean;
    sort_order?: number;
  } | null;

  if (!body?.id) return NextResponse.json({ error: 'Reason id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const updates: Record<string, unknown> = {};
  if (body.label !== undefined) updates.label = body.label.trim();
  if (body.category !== undefined) updates.category = body.category.trim();
  if (body.description !== undefined) updates.description = body.description?.trim() || null;
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);
  if (body.sort_order !== undefined) updates.sort_order = Number(body.sort_order) || 100;

  const { error } = await sb.from('rejection_reasons').update(updates).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Reason id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('rejection_reasons').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
