import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';
import { encryptSecret, getWhatsAppConfig } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const cfg = await getWhatsAppConfig();
  const origin =
    req.headers.get('x-forwarded-proto') && req.headers.get('x-forwarded-host')
      ? `${req.headers.get('x-forwarded-proto')?.split(',')[0]}://${req.headers.get('x-forwarded-host')?.split(',')[0]}`
      : new URL(req.url).origin;

  const svc = createServiceSupabase();
  let lastTestedAt: string | null = null;
  let lastStatus = cfg.configured ? (cfg.isEnabled ? 'Configured' : 'Disabled') : 'Not Configured';
  let migrationReady = true;

  if (svc) {
    const { data, error } = await svc
      .from('whatsapp_settings')
      .select('last_tested_at, last_status, updated_at')
      .eq('id', 'default')
      .maybeSingle();
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      migrationReady = false;
    } else if (data) {
      lastTestedAt = data.last_tested_at || null;
      lastStatus = data.last_status || lastStatus;
    }
  }

  return NextResponse.json({
    migration_ready: migrationReady,
    source: cfg.source,
    configured: cfg.configured,
    is_enabled: cfg.isEnabled,
    business_phone_number: cfg.businessPhoneNumber,
    phone_number_id: cfg.phoneNumberId,
    waba_id: cfg.wabaId,
    has_access_token: Boolean(cfg.accessToken),
    has_webhook_verify_token: Boolean(cfg.webhookVerifyToken),
    has_app_secret: Boolean(cfg.appSecret),
    webhook_url: `${origin}/api/whatsapp/webhook`,
    last_tested_at: lastTestedAt,
    last_status: lastStatus,
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as {
    action?: 'save' | 'test';
    business_phone_number?: string;
    phone_number_id?: string;
    waba_id?: string;
    access_token?: string;
    webhook_verify_token?: string;
    app_secret?: string;
    is_enabled?: boolean;
  } | null;

  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const svc = createServiceSupabase();
  if (!svc) {
    return NextResponse.json(
      { error: 'Service role database client is not configured on the server.' },
      { status: 503 }
    );
  }

  if (body.action === 'test') {
    const cfg = await getWhatsAppConfig();
    if (!cfg.phoneNumberId || !cfg.accessToken) {
      return NextResponse.json(
        { ok: false, error: 'Phone Number ID and Access Token are required before testing.' },
        { status: 400 }
      );
    }
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`,
        {
          headers: { Authorization: `Bearer ${cfg.accessToken}` },
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
        error?: { message?: string };
      };
      const statusText = res.ok
        ? `Connected${json.verified_name ? ` (${json.verified_name})` : ''}`
        : `Error: ${json?.error?.message || `HTTP ${res.status}`}`;

      await svc
        .from('whatsapp_settings')
        .upsert(
          {
            id: 'default',
            last_tested_at: new Date().toISOString(),
            last_status: statusText.slice(0, 200),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

      if (!res.ok) {
        return NextResponse.json({ ok: false, error: statusText }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        status: statusText,
        display_phone_number: json.display_phone_number || null,
        verified_name: json.verified_name || null,
        quality_rating: json.quality_rating || null,
      });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : 'Connection test failed.' },
        { status: 502 }
      );
    }
  }

  // Save encrypted credentials (never return or log secret values)
  const { data: existing } = await svc.from('whatsapp_settings').select('*').eq('id', 'default').maybeSingle();
  const payload: Record<string, unknown> = {
    id: 'default',
    business_phone_number: String(body.business_phone_number ?? existing?.business_phone_number ?? '').trim(),
    phone_number_id: String(body.phone_number_id ?? existing?.phone_number_id ?? '').trim(),
    waba_id: String(body.waba_id ?? existing?.waba_id ?? '').trim(),
    is_enabled: body.is_enabled !== undefined ? Boolean(body.is_enabled) : Boolean(existing?.is_enabled),
    updated_at: new Date().toISOString(),
    updated_by: session.login_id,
  };

  if (typeof body.access_token === 'string' && body.access_token.trim().length > 0) {
    payload.access_token_enc = encryptSecret(body.access_token.trim());
  }
  if (typeof body.webhook_verify_token === 'string' && body.webhook_verify_token.trim().length > 0) {
    payload.webhook_verify_token_enc = encryptSecret(body.webhook_verify_token.trim());
  }
  if (typeof body.app_secret === 'string' && body.app_secret.trim().length > 0) {
    payload.app_secret_enc = encryptSecret(body.app_secret.trim());
  }

  const { error } = await svc.from('whatsapp_settings').upsert(payload, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const userSb = createUserSupabase(session.sb_at);
  if (userSb) {
    await userSb.from('audit_logs').insert({
      actor_user_id: session.uid,
      actor_login_id: session.login_id,
      action: 'WhatsApp Settings Updated',
      entity: 'whatsapp_settings',
      entity_id: 'default',
      details: {
        is_enabled: payload.is_enabled,
        has_phone_number_id: Boolean(payload.phone_number_id),
        has_waba_id: Boolean(payload.waba_id),
        token_rotated: Boolean(payload.access_token_enc),
        verify_token_rotated: Boolean(payload.webhook_verify_token_enc),
        app_secret_rotated: Boolean(payload.app_secret_enc),
      },
    });
  }

  return NextResponse.json({ ok: true });
}
