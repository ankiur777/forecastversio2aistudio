import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';
import { normalizeIndianE164, renderTemplateVariables, sendWhatsAppCloudMessage } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    template_key?: string | null;
    message_text?: string;
    idempotency_key?: string;
    application_status?: string;
    use_meta_template?: boolean;
  } | null;

  const leadId = typeof body?.lead_id === 'string' ? body.lead_id.trim() : '';
  if (!UUID_RE.test(leadId)) {
    return NextResponse.json({ error: 'Valid customer lead ID required.' }, { status: 400 });
  }

  let leadQuery = sb
    .from('leads')
    .select('id, customer_name, mobile, loan_category, required_loan_amount, status, assigned_to, whatsapp_opt_in')
    .eq('id', leadId);
  if (!adminCaller) {
    leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }
  const { data: lead, error: leadErr } = await leadQuery.maybeSingle();
  if (leadErr) {
    // Fallback if whatsapp_opt_in column is not yet migrated
    if (leadErr.code === '42703') {
      let lq2 = sb
        .from('leads')
        .select('id, customer_name, mobile, loan_category, required_loan_amount, status, assigned_to')
        .eq('id', leadId);
      if (!adminCaller) {
        lq2 = lq2.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
      }
      const fallbackLead = await lq2.maybeSingle();
      if (!fallbackLead.data) {
        return NextResponse.json({ error: 'Customer lead not found or not accessible.' }, { status: 404 });
      }
      return NextResponse.json(
        { error: 'Please apply the latest database migration before sending WhatsApp messages.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: leadErr.message }, { status: 400 });
  }
  if (!lead) {
    return NextResponse.json({ error: 'Customer lead not found or not accessible.' }, { status: 404 });
  }
  if (lead.whatsapp_opt_in === false) {
    return NextResponse.json(
      { error: 'This customer has opted out of WhatsApp messages. Respecting opt-out.' },
      { status: 403 }
    );
  }

  // Deduplication check
  const idempotencyKey =
    typeof body?.idempotency_key === 'string' && body.idempotency_key.trim()
      ? body.idempotency_key.trim().slice(0, 120)
      : null;

  if (idempotencyKey) {
    const { data: existing } = await sb
      .from('whatsapp_messages')
      .select('id, status, wa_message_id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ ok: existing.status !== 'failed', duplicate: true, message: existing });
    }
  }

  let tpl: {
    template_key: string;
    body_text: string;
    meta_template_name: string | null;
    language_code: string | null;
    approval_status: string;
    allow_edit: boolean;
  } | null = null;

  if (body?.template_key) {
    const { data: t } = await sb
      .from('whatsapp_templates')
      .select('template_key, body_text, meta_template_name, language_code, approval_status, allow_edit')
      .eq('template_key', body.template_key)
      .eq('is_active', true)
      .maybeSingle();
    tpl = t;
  }

  const vars = {
    customer_name: lead.customer_name,
    loan_type: lead.loan_category,
    loan_amount: lead.required_loan_amount
      ? `Rs. ${Number(lead.required_loan_amount).toLocaleString('en-IN')}`
      : 'your requested amount',
    employee_name: session.name || session.login_id,
    application_status: body?.application_status || lead.status,
  };

  let finalBody = (typeof body?.message_text === 'string' ? body.message_text.trim() : '');
  if (tpl && (!finalBody || !tpl.allow_edit)) {
    finalBody = renderTemplateVariables(tpl.body_text, vars);
  }
  if (!finalBody) {
    return NextResponse.json({ error: 'Message text is required.' }, { status: 400 });
  }

  const sendAsMetaTemplate = Boolean(body?.use_meta_template && tpl?.meta_template_name);
  if (sendAsMetaTemplate && tpl?.approval_status !== 'APPROVED') {
    return NextResponse.json(
      { error: 'This Meta template is not marked APPROVED yet. Approve it in Meta Business Manager first.' },
      { status: 400 }
    );
  }

  const sendRes = await sendWhatsAppCloudMessage({
    to: lead.mobile,
    body: finalBody,
    metaTemplateName: sendAsMetaTemplate ? tpl?.meta_template_name : null,
    languageCode: tpl?.language_code || 'en',
  });

  const saved = await sb
    .from('whatsapp_messages')
    .insert({
      lead_id: lead.id,
      employee_id: session.team_member_id || lead.assigned_to || null,
      employee_name: session.name || session.login_id,
      direction: 'outgoing',
      to_phone: normalizeIndianE164(lead.mobile),
      wa_message_id: sendRes.ok ? sendRes.messageId : null,
      idempotency_key: idempotencyKey,
      template_key: tpl?.template_key || null,
      message_type: sendAsMetaTemplate ? 'template' : 'text',
      body: finalBody.slice(0, 4096),
      status: sendRes.ok ? 'sent' : 'failed',
      failure_reason: sendRes.ok ? null : sendRes.error,
    })
    .select('*')
    .single();

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: sendRes.ok ? 'WhatsApp Message Sent' : 'WhatsApp Message Failed',
    entity: 'whatsapp_messages',
    entity_id: saved.data?.id || null,
    details: {
      lead_id: lead.id,
      template_key: tpl?.template_key || null,
      status: sendRes.ok ? 'sent' : 'failed',
    },
  });

  if (!sendRes.ok) {
    return NextResponse.json({ error: sendRes.error, message: saved.data || null }, { status: sendRes.status });
  }

  return NextResponse.json({ ok: true, message: saved.data || null });
}
