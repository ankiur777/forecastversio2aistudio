import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { hashApiKey, ingestCapturedLead, type LeadProvider } from '@/lib/lead-capture-server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';
import { encryptSecret } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PROVIDERS = new Set<LeadProvider>(['website', 'meta', 'google', 'whatsapp', 'landing_page', 'partner']);

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const svc = createServiceSupabase();
  if (!svc) return NextResponse.json({ error: 'Database service client unavailable.' }, { status: 503 });

  const origin =
    req.headers.get('x-forwarded-proto') && req.headers.get('x-forwarded-host')
      ? `${req.headers.get('x-forwarded-proto')?.split(',')[0]}://${req.headers.get('x-forwarded-host')?.split(',')[0]}`
      : new URL(req.url).origin;

  const [intRes, mapRes, ruleRes, evtRes, memRes] = await Promise.all([
    svc.from('lead_integrations').select('id, provider, display_name, is_enabled, status, access_token_enc, webhook_verify_token_enc, app_secret_enc, api_key_hash, config, last_sync_at, last_lead_at, last_error, updated_at').order('provider'),
    svc.from('lead_form_mappings').select('*').order('created_at', { ascending: false }),
    svc.from('lead_assignment_rules').select('*').order('priority', { ascending: true }),
    svc.from('lead_capture_events').select('id, provider, external_lead_id, event_type, status, lead_id, error_message, retry_count, processed_at, created_at').order('created_at', { ascending: false }).limit(100),
    svc.from('team_members').select('id, name, role, department, is_active').eq('is_active', true).neq('role', 'Super Admin').order('name'),
  ]);

  if (intRes.error && (intRes.error.code === '42P01' || intRes.error.code === 'PGRST205')) {
    return NextResponse.json({
      migration_pending: true,
      integrations: [],
      mappings: [],
      rules: [],
      events: [],
      members: memRes.data || [],
      webhooks: {},
    });
  }

  // Mask all secrets before sending to browser
  const integrations = (intRes.data || []).map((r: Record<string, unknown>) => ({
    id: r.id,
    provider: r.provider,
    display_name: r.display_name,
    is_enabled: r.is_enabled,
    status: r.status,
    has_access_token: Boolean(r.access_token_enc),
    has_verify_token: Boolean(r.webhook_verify_token_enc),
    has_app_secret: Boolean(r.app_secret_enc),
    has_api_key: Boolean(r.api_key_hash),
    config: r.config || {},
    last_sync_at: r.last_sync_at,
    last_lead_at: r.last_lead_at,
    last_error: r.last_error,
    updated_at: r.updated_at,
  }));

  const events = evtRes.data || [];
  const failedCountByProvider: Record<string, number> = {};
  for (const e of events as Array<{ provider: string; status: string }>) {
    if (e.status === 'failed') {
      failedCountByProvider[e.provider] = (failedCountByProvider[e.provider] || 0) + 1;
    }
  }

  return NextResponse.json({
    migration_pending: false,
    integrations: integrations.map((i) => ({
      ...i,
      failed_events: failedCountByProvider[String(i.provider)] || 0,
    })),
    mappings: mapRes.data || [],
    rules: ruleRes.data || [],
    events,
    members: memRes.data || [],
    webhooks: {
      website: `${origin}/api/lead-capture/website`,
      landing_page: `${origin}/api/lead-capture/website`,
      meta: `${origin}/api/lead-capture/meta`,
      google: `${origin}/api/lead-capture/google`,
      whatsapp: `${origin}/api/whatsapp/webhook`,
      partner: `${origin}/api/lead-capture/partner`,
    },
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== 'string') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const svc = createServiceSupabase();
  const userSb = createUserSupabase(session.sb_at);
  if (!svc) return NextResponse.json({ error: 'Database service client unavailable.' }, { status: 503 });

  const action = body.action;

  // 1. Save integration settings (encrypted secrets)
  if (action === 'save_integration') {
    const provider = String(body.provider || '') as LeadProvider;
    if (!VALID_PROVIDERS.has(provider)) {
      return NextResponse.json({ error: 'Invalid provider.' }, { status: 400 });
    }
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      updated_by: session.login_id,
    };
    if (body.is_enabled !== undefined) updates.is_enabled = Boolean(body.is_enabled);
    if (body.config && typeof body.config === 'object') updates.config = body.config;
    if (typeof body.access_token === 'string' && body.access_token.trim()) {
      updates.access_token_enc = encryptSecret(body.access_token.trim());
    }
    if (typeof body.webhook_verify_token === 'string' && body.webhook_verify_token.trim()) {
      updates.webhook_verify_token_enc = encryptSecret(body.webhook_verify_token.trim());
    }
    if (typeof body.app_secret === 'string' && body.app_secret.trim()) {
      updates.app_secret_enc = encryptSecret(body.app_secret.trim());
    }
    if (body.is_enabled === true && (provider === 'website' || provider === 'landing_page')) {
      updates.status = 'connected';
    }

    const { error } = await svc.from('lead_integrations').update(updates).eq('provider', provider);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (userSb) {
      await userSb.from('audit_logs').insert({
        actor_user_id: session.uid,
        actor_login_id: session.login_id,
        action: 'Lead Integration Updated',
        entity: 'lead_integrations',
        entity_id: provider,
        details: {
          is_enabled: updates.is_enabled,
          token_rotated: Boolean(updates.access_token_enc),
          secret_rotated: Boolean(updates.app_secret_enc),
        },
      });
    }
    return NextResponse.json({ ok: true });
  }

  // 2. Generate one-time Partner / DSA API Key (stores SHA-256 hash only)
  if (action === 'generate_partner_key') {
    const rawKey = `vf_pk_${crypto.randomBytes(24).toString('base64url')}`;
    const apiKeyHash = hashApiKey(rawKey);
    const { error } = await svc
      .from('lead_integrations')
      .update({
        api_key_hash: apiKeyHash,
        is_enabled: true,
        status: 'connected',
        updated_by: session.login_id,
        updated_at: new Date().toISOString(),
      })
      .eq('provider', 'partner');
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (userSb) {
      await userSb.from('audit_logs').insert({
        actor_user_id: session.uid,
        actor_login_id: session.login_id,
        action: 'Partner Lead API Key Rotated',
        entity: 'lead_integrations',
        entity_id: 'partner',
      });
    }
    return NextResponse.json({ ok: true, api_key: rawKey });
  }

  // 3. Test Meta Lead Ads Graph API connection & list Pages/Forms
  if (action === 'test_meta') {
    const { data: row } = await svc.from('lead_integrations').select('access_token_enc').eq('provider', 'meta').maybeSingle();
    const { decryptSecret } = await import('@/lib/whatsapp-server');
    const token = decryptSecret(row?.access_token_enc as string | null) || process.env.META_LEAD_ACCESS_TOKEN || '';
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Meta Access Token is not configured yet.' }, { status: 400 });
    }
    try {
      const res = await fetch('https://graph.facebook.com/v21.0/me/accounts?fields=id,name,leadgen_forms{id,name,status}', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: Array<{ id: string; name: string; leadgen_forms?: { data?: Array<{ id: string; name: string; status: string }> } }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        const msg = json?.error?.message || `Meta API HTTP ${res.status}`;
        await svc.from('lead_integrations').update({ status: 'error', last_error: msg }).eq('provider', 'meta');
        return NextResponse.json({ ok: false, error: msg }, { status: 400 });
      }
      await svc.from('lead_integrations').update({ status: 'connected', last_sync_at: new Date().toISOString(), last_error: null }).eq('provider', 'meta');
      return NextResponse.json({
        ok: true,
        pages: (json.data || []).map((p) => ({
          id: p.id,
          name: p.name,
          forms: p.leadgen_forms?.data || [],
        })),
      });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Meta test failed.' }, { status: 502 });
    }
  }

  // 4. Create / update form field mapping
  if (action === 'save_mapping') {
    const provider = String(body.provider || 'meta') as LeadProvider;
    const formId = String(body.form_id || '').trim().slice(0, 120);
    if (!VALID_PROVIDERS.has(provider) || !formId) {
      return NextResponse.json({ error: 'Provider and Form ID are required.' }, { status: 400 });
    }
    const { data, error } = await svc
      .from('lead_form_mappings')
      .upsert(
        {
          provider,
          page_id: body.page_id ? String(body.page_id).trim() : null,
          page_name: body.page_name ? String(body.page_name).trim() : null,
          form_id: formId,
          form_name: body.form_name ? String(body.form_name).trim() : formId,
          default_loan_category: body.default_loan_category ? String(body.default_loan_category).trim() : 'Personal Loan',
          default_lead_source: body.default_lead_source ? String(body.default_lead_source).trim() : null,
          field_map: body.field_map && typeof body.field_map === 'object' ? body.field_map : {},
          is_enabled: body.is_enabled !== false,
          created_by: session.login_id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'provider,form_id' }
      )
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, mapping: data });
  }

  // 5. Save assignment rule
  if (action === 'save_rule') {
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return NextResponse.json({ error: 'Rule name is required.' }, { status: 400 });
    const strategy = ['round_robin', 'employee', 'team'].includes(String(body.strategy || ''))
      ? String(body.strategy)
      : 'round_robin';
    const memberIds = Array.isArray(body.team_member_ids)
      ? body.team_member_ids.filter((id): id is string => typeof id === 'string' && UUID_RE.test(id))
      : [];

    const payload = {
      name,
      priority: Math.max(1, Math.min(999, Number(body.priority) || 100)),
      strategy,
      match_city: body.match_city ? String(body.match_city).trim() : null,
      match_loan_category: body.match_loan_category ? String(body.match_loan_category).trim() : null,
      match_lead_source: body.match_lead_source ? String(body.match_lead_source).trim() : null,
      team_member_ids: memberIds,
      team_name: body.team_name ? String(body.team_name).trim() : null,
      create_followup_task: body.create_followup_task !== false,
      send_whatsapp_welcome: Boolean(body.send_whatsapp_welcome),
      sla_uncontacted_hours: Math.max(1, Math.min(72, Number(body.sla_uncontacted_hours) || 2)),
      manager_escalation_hours: Math.max(1, Math.min(168, Number(body.manager_escalation_hours) || 24)),
      is_active: body.is_active !== false,
      created_by: session.login_id,
      updated_at: new Date().toISOString(),
    };

    const ruleId = typeof body.id === 'string' && UUID_RE.test(body.id) ? body.id : null;
    const res = ruleId
      ? await svc.from('lead_assignment_rules').update(payload).eq('id', ruleId).select('*').single()
      : await svc.from('lead_assignment_rules').insert(payload).select('*').single();

    if (res.error) return NextResponse.json({ error: res.error.message }, { status: 400 });
    return NextResponse.json({ ok: true, rule: res.data });
  }

  // 6. Safely retry failed webhook event
  if (action === 'retry_event') {
    const eventId = typeof body.event_id === 'string' && UUID_RE.test(body.event_id) ? body.event_id : '';
    if (!eventId) return NextResponse.json({ error: 'Valid event_id required.' }, { status: 400 });

    const { data: ev } = await svc.from('lead_capture_events').select('*').eq('id', eventId).maybeSingle();
    if (!ev || ev.status !== 'failed') {
      return NextResponse.json({ error: 'Only failed events can be retried.' }, { status: 400 });
    }
    const p = (ev.payload || {}) as Record<string, unknown>;
    const fields = (p.fields && typeof p.fields === 'object' ? p.fields : p) as Record<string, unknown>;
    await svc.from('lead_capture_events').update({ retry_count: Number(ev.retry_count || 0) + 1 }).eq('id', eventId);

    const retryRes = await ingestCapturedLead({
      provider: (ev.provider as LeadProvider) || 'website',
      customerName: String(fields.customer_name || fields.full_name || fields.name || 'Retry Lead'),
      mobile: String(fields.mobile || fields.phone || fields.phone_number || ''),
      email: fields.email ? String(fields.email) : null,
      city: fields.city ? String(fields.city) : null,
      loanCategory: fields.loan_category ? String(fields.loan_category) : 'Personal Loan',
      requiredLoanAmount: fields.required_loan_amount as number | string | null,
      skipEventLogId: eventId,
      rawPayload: p,
    });
    return NextResponse.json({ ok: retryRes.ok, result: retryRes });
  }

  // 7. Run SLA check for uncontacted / no-follow-up leads (idempotent dedupe keys)
  if (action === 'run_sla_check') {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString();
    const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data: uncontacted } = await svc
      .from('leads')
      .select('id, customer_name, assigned_to, created_at')
      .eq('status', 'New Lead')
      .eq('is_archived', false)
      .lte('created_at', twoHoursAgo)
      .limit(100);

    let notified = 0;
    for (const l of (uncontacted || []) as Array<{ id: string; customer_name: string; assigned_to: string | null; created_at: string }>) {
      const todayKey = new Date().toISOString().slice(0, 10);
      const { error } = await svc.from('lead_notifications').insert({
        lead_id: l.id,
        recipient_employee_id: l.assigned_to,
        recipient_role: l.assigned_to ? 'employee' : 'admin',
        notification_type: 'no_followup',
        dedupe_key: `sla_nofu:${l.id}:${todayKey}`,
        title: 'Lead awaiting first follow-up',
        message: `${l.customer_name} has not been contacted yet.`,
      });
      if (!error) notified += 1;

      if (l.created_at <= dayAgo) {
        await svc.from('lead_notifications').upsert(
          {
            lead_id: l.id,
            recipient_role: 'manager',
            notification_type: 'uncontacted_escalation',
            dedupe_key: `sla_esc:${l.id}:${todayKey}`,
            title: 'SLA Escalation: Uncontacted > 24h',
            message: `${l.customer_name} remains in New Lead status for over 24 hours.`,
          },
          { onConflict: 'dedupe_key' }
        );
      }
    }
    return NextResponse.json({ ok: true, notified });
  }

  return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const resource = url.searchParams.get('resource') || 'rule';
  const id = url.searchParams.get('id')?.trim() || '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid ID required.' }, { status: 400 });

  const svc = createServiceSupabase();
  if (!svc) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const table = resource === 'mapping' ? 'lead_form_mappings' : 'lead_assignment_rules';
  const { error } = await svc.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
