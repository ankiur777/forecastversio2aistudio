import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_APPROVAL = new Set(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']);

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [tplRes, ruleRes] = await Promise.all([
    sb.from('whatsapp_templates').select('*').order('created_at', { ascending: true }),
    adminCaller
      ? sb.from('whatsapp_automation_rules').select('*').order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (tplRes.error) {
    const missing = tplRes.error.code === '42P01' || tplRes.error.code === 'PGRST205';
    return NextResponse.json({
      templates: [],
      rules: [],
      migration_pending: missing,
      error: missing ? undefined : tplRes.error.message,
    });
  }

  return NextResponse.json({
    templates: tplRes.data || [],
    rules: ruleRes.data || [],
    migration_pending: false,
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const templateKey = String(body.template_key || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .slice(0, 64);
  const name = String(body.name || '').trim().slice(0, 120);
  const bodyText = String(body.body_text || '').trim().slice(0, 2000);
  const category = ['UTILITY', 'MARKETING', 'AUTHENTICATION'].includes(String(body.category || ''))
    ? String(body.category)
    : 'UTILITY';
  const approvalStatus = VALID_APPROVAL.has(String(body.approval_status || '')) ? String(body.approval_status) : 'DRAFT';

  if (!templateKey || !name || !bodyText) {
    return NextResponse.json({ error: 'Template key, name, and body text are required.' }, { status: 400 });
  }

  const { data, error } = await sb
    .from('whatsapp_templates')
    .insert({
      template_key: templateKey,
      name,
      category,
      language_code: String(body.language_code || 'en').trim().slice(0, 10),
      meta_template_name: body.meta_template_name ? String(body.meta_template_name).trim().slice(0, 100) : null,
      approval_status: approvalStatus,
      body_text: bodyText,
      allow_edit: body.allow_edit !== false,
      is_active: body.is_active !== false,
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'WhatsApp Template Created',
    entity: 'whatsapp_templates',
    entity_id: data?.id || null,
    details: { template_key: templateKey, approval_status: approvalStatus },
  });

  return NextResponse.json({ ok: true, template: data });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid record ID required.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body.resource === 'rules') {
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.is_enabled !== undefined) updates.is_enabled = Boolean(body.is_enabled);
    if (body.template_key !== undefined) updates.template_key = body.template_key ? String(body.template_key).trim() : null;
    if (body.conditions && typeof body.conditions === 'object') updates.conditions = body.conditions;

    const { data, error } = await sb
      .from('whatsapp_automation_rules')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await sb.from('audit_logs').insert({
      actor_user_id: session.uid,
      actor_login_id: session.login_id,
      action: 'WhatsApp Rule Updated',
      entity: 'whatsapp_automation_rules',
      entity_id: id,
      details: updates,
    });
    return NextResponse.json({ ok: true, rule: data });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim().slice(0, 120);
  if (typeof body.body_text === 'string' && body.body_text.trim()) updates.body_text = body.body_text.trim().slice(0, 2000);
  if (body.meta_template_name !== undefined) {
    updates.meta_template_name = body.meta_template_name ? String(body.meta_template_name).trim().slice(0, 100) : null;
  }
  if (body.language_code && typeof body.language_code === 'string') {
    updates.language_code = body.language_code.trim().slice(0, 10);
  }
  if (body.approval_status && VALID_APPROVAL.has(String(body.approval_status))) {
    updates.approval_status = String(body.approval_status);
  }
  if (body.allow_edit !== undefined) updates.allow_edit = Boolean(body.allow_edit);
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

  const { data, error } = await sb
    .from('whatsapp_templates')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'WhatsApp Template Updated',
    entity: 'whatsapp_templates',
    entity_id: id,
    details: { approval_status: updates.approval_status, is_active: updates.is_active },
  });

  return NextResponse.json({ ok: true, template: data });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid template ID required.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('whatsapp_templates').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'WhatsApp Template Deleted',
    entity: 'whatsapp_templates',
    entity_id: id,
  });

  return NextResponse.json({ ok: true });
}
