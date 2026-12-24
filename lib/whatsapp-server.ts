import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceSupabase } from './cashfree';

const globalForWa = globalThis as unknown as { __vfWaEncKey?: Buffer };

function getEncryptionKey(): Buffer {
  const seed = (process.env.SESSION_SECRET || process.env.WHATSAPP_APP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (seed.length >= 16) {
    return crypto.createHash('sha256').update(`vf-wa:${seed}`).digest();
  }
  if (!globalForWa.__vfWaEncKey) {
    globalForWa.__vfWaEncKey = crypto.randomBytes(32);
  }
  return globalForWa.__vfWaEncKey;
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string | null | undefined): string {
  if (!ciphertext) return '';
  try {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) return '';
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(parts[0], 'base64url')
    );
    decipher.setAuthTag(Buffer.from(parts[1], 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[2], 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}

export type WhatsAppRuntimeConfig = {
  businessPhoneNumber: string;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
  webhookVerifyToken: string;
  appSecret: string;
  isEnabled: boolean;
  configured: boolean;
  source: 'env' | 'database' | 'none';
};

export async function getWhatsAppConfig(): Promise<WhatsAppRuntimeConfig> {
  const envPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const envWabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
  const envToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const envVerify = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
  const envSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();

  if (envPhoneId && envToken) {
    return {
      businessPhoneNumber: (process.env.WHATSAPP_BUSINESS_PHONE_NUMBER || '').trim(),
      phoneNumberId: envPhoneId,
      wabaId: envWabaId,
      accessToken: envToken,
      webhookVerifyToken: envVerify,
      appSecret: envSecret,
      isEnabled: true,
      configured: true,
      source: 'env',
    };
  }

  const svc = createServiceSupabase();
  if (svc) {
    const { data } = await svc.from('whatsapp_settings').select('*').eq('id', 'default').maybeSingle();
    if (data) {
      const token = decryptSecret(data.access_token_enc);
      const phoneNumberId = String(data.phone_number_id || '').trim();
      return {
        businessPhoneNumber: String(data.business_phone_number || ''),
        phoneNumberId,
        wabaId: String(data.waba_id || ''),
        accessToken: token,
        webhookVerifyToken: decryptSecret(data.webhook_verify_token_enc) || envVerify,
        appSecret: decryptSecret(data.app_secret_enc) || envSecret,
        isEnabled: Boolean(data.is_enabled),
        configured: Boolean(phoneNumberId && token),
        source: phoneNumberId && token ? 'database' : 'none',
      };
    }
  }

  return {
    businessPhoneNumber: '',
    phoneNumberId: '',
    wabaId: '',
    accessToken: '',
    webhookVerifyToken: envVerify,
    appSecret: envSecret,
    isEnabled: false,
    configured: false,
    source: 'none',
  };
}

export function normalizeIndianE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function renderTemplateVariables(
  body: string,
  vars: Record<string, string | number | null | undefined>
): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = vars[key];
    return val !== null && val !== undefined && String(val).trim() !== '' ? String(val) : '';
  });
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(signatureHeader.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function sendWhatsAppCloudMessage(input: {
  to: string;
  body: string;
  metaTemplateName?: string | null;
  languageCode?: string;
  templateParams?: string[];
  config?: WhatsAppRuntimeConfig;
}): Promise<{ ok: true; messageId: string } | { ok: false; status: number; error: string }> {
  const cfg = input.config || (await getWhatsAppConfig());
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      error:
        'WhatsApp Business Cloud API is not configured yet. Set Phone Number ID & Access Token in Admin > WhatsApp Settings (or server environment variables).',
    };
  }
  if (!cfg.isEnabled) {
    return { ok: false, status: 400, error: 'WhatsApp integration is currently disabled in Admin settings.' };
  }

  const toE164 = normalizeIndianE164(input.to);
  if (!toE164) {
    return { ok: false, status: 400, error: 'Invalid recipient mobile number.' };
  }

  const payload = input.metaTemplateName
    ? {
        messaging_product: 'whatsapp',
        to: toE164,
        type: 'template',
        template: {
          name: input.metaTemplateName,
          language: { code: input.languageCode || 'en' },
          ...(input.templateParams && input.templateParams.length > 0
            ? {
                components: [
                  {
                    type: 'body',
                    parameters: input.templateParams.map((t) => ({ type: 'text', text: String(t).slice(0, 120) })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toE164,
        type: 'text',
        text: { preview_url: false, body: input.body.slice(0, 4096) },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json?.error?.message || `WhatsApp API error (${res.status})`,
      };
    }
    const messageId = json?.messages?.[0]?.id || '';
    if (!messageId) {
      return { ok: false, status: 502, error: 'WhatsApp API did not return a message ID.' };
    }
    return { ok: true, messageId };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Network error calling WhatsApp Cloud API.',
    };
  }
}

export async function triggerWhatsAppAutomation(
  db: SupabaseClient,
  input: {
    triggerEvent:
      | 'new_lead_created'
      | 'documents_pending'
      | 'application_submitted'
      | 'application_status_changed'
      | 'followup_due';
    leadId: string;
    dedupeKey: string;
    variables: Record<string, string | number | null | undefined>;
    actorName?: string;
  }
): Promise<{ sent: boolean; skippedReason?: string }> {
  const { data: rule } = await db
    .from('whatsapp_automation_rules')
    .select('*')
    .eq('trigger_event', input.triggerEvent)
    .eq('is_enabled', true)
    .maybeSingle();

  if (!rule || !rule.template_key) return { sent: false, skippedReason: 'Automation rule disabled.' };

  const [{ data: lead }, { data: tpl }] = await Promise.all([
    db.from('leads').select('id, mobile, customer_name, whatsapp_opt_in, assigned_to').eq('id', input.leadId).maybeSingle(),
    db.from('whatsapp_templates').select('*').eq('template_key', rule.template_key).eq('is_active', true).maybeSingle(),
  ]);

  if (!lead || !tpl) return { sent: false, skippedReason: 'Lead or template not found.' };
  if (lead.whatsapp_opt_in === false) return { sent: false, skippedReason: 'Customer opted out of WhatsApp.' };
  if (tpl.approval_status !== 'APPROVED') {
    return { sent: false, skippedReason: 'Template must be APPROVED in Meta Business Manager before automated sending.' };
  }

  // Deduplication check
  const { data: dup } = await db
    .from('whatsapp_messages')
    .select('id')
    .eq('idempotency_key', input.dedupeKey)
    .maybeSingle();
  if (dup) return { sent: false, skippedReason: 'Duplicate message prevented.' };

  const body = renderTemplateVariables(tpl.body_text, input.variables);
  const res = await sendWhatsAppCloudMessage({
    to: lead.mobile,
    body,
    metaTemplateName: tpl.meta_template_name || null,
    languageCode: tpl.language_code || 'en',
  });

  await db.from('whatsapp_messages').insert({
    lead_id: lead.id,
    employee_id: lead.assigned_to || null,
    employee_name: input.actorName || 'Automation',
    direction: 'outgoing',
    to_phone: normalizeIndianE164(lead.mobile),
    wa_message_id: res.ok ? res.messageId : null,
    idempotency_key: input.dedupeKey,
    template_key: tpl.template_key,
    message_type: tpl.meta_template_name ? 'template' : 'text',
    body,
    status: res.ok ? 'sent' : 'failed',
    failure_reason: res.ok ? null : res.error,
    automation_rule_id: rule.id,
  });

  return res.ok ? { sent: true } : { sent: false, skippedReason: res.error };
}
