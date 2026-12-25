import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { readBoundedTextBody, timingSafeCompare } from '@/lib/security';
import { getWhatsAppConfig, normalizeIndianE164, verifyMetaWebhookSignature } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Meta webhook subscription verification
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  const cfg = await getWhatsAppConfig();
  if (mode === 'subscribe' && cfg.webhookVerifyToken && timingSafeCompare(token, cfg.webhookVerifyToken) && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return NextResponse.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

type MetaWebhookPayload = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        statuses?: Array<{
          id?: string;
          status?: 'sent' | 'delivered' | 'read' | 'failed';
          errors?: Array<{ title?: string; message?: string }>;
        }>;
        messages?: Array<{
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
};

export async function POST(req: Request) {
  const bounded = await readBoundedTextBody(req, 256 * 1024);
  if (!bounded.ok) return bounded.response;
  const rawBody = bounded.text;
  const signature = req.headers.get('x-hub-signature-256');
  const cfg = await getWhatsAppConfig();

  // Fail closed when webhook secret is configured or missing
  if (!cfg.appSecret || !verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const svc = createServiceSupabase();
  if (!svc) {
    return NextResponse.json({ ok: true, skipped: 'Database client unavailable.' });
  }

  const nowIso = new Date().toISOString();

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;

      // Delivery / Read / Failed status updates
      for (const st of value.statuses || []) {
        if (!st.id || !st.status) continue;
        const updates: Record<string, unknown> = { status: st.status };
        if (st.status === 'delivered') updates.delivered_at = nowIso;
        if (st.status === 'read') updates.read_at = nowIso;
        if (st.status === 'failed') {
          updates.failure_reason = st.errors?.[0]?.message || st.errors?.[0]?.title || 'Delivery failed';
        }
        await svc.from('whatsapp_messages').update(updates).eq('wa_message_id', st.id);
      }

      // Incoming customer replies & STOP opt-out
      for (const msg of value.messages || []) {
        if (!msg.id || !msg.from) continue;
        const normalized = normalizeIndianE164(msg.from);
        const last10 = normalized ? normalized.slice(-10) : '';
        const textBody = msg.text?.body?.trim() || `[${msg.type || 'media'} message]`;

        // Match customer lead by last 10 mobile digits
        const { data: candidates } = last10
          ? await svc
              .from('leads')
              .select('id, mobile, assigned_to')
              .ilike('mobile', `%${last10}%`)
              .order('updated_at', { ascending: false })
              .limit(5)
          : { data: [] };

        let matchedLead = (candidates || []).find(
          (l: { id: string; mobile: string | null }) =>
            (l.mobile || '').replace(/\D/g, '').slice(-10) === last10
        );

        // Auto-capture new WhatsApp enquiry into CRM when integration is enabled
        if (!matchedLead && last10 && !/^(stop|unsubscribe|opt\s*out)$/i.test(textBody)) {
          const { getLeadIntegrationConfig, ingestCapturedLead } = await import('@/lib/lead-capture-server');
          const waLeadCfg = await getLeadIntegrationConfig('whatsapp');
          if (waLeadCfg.isEnabled) {
            const cap = await ingestCapturedLead({
              provider: 'whatsapp',
              idempotencyKey: `whatsapp:${msg.id}`,
              customerName: `WhatsApp Lead (${last10})`,
              mobile: last10,
              leadSource: 'WhatsApp',
              notes: textBody.slice(0, 500),
              externalLeadId: msg.id,
              consentGiven: true,
              rawPayload: { wa_message_id: msg.id, from: normalized, text: textBody.slice(0, 500) },
            });
            if (cap.leadId) {
              matchedLead = { id: cap.leadId, mobile: last10, assigned_to: cap.assignedTo || null };
            }
          }
        }

        await svc.from('whatsapp_messages').upsert(
          {
            lead_id: matchedLead?.id || null,
            employee_id: matchedLead?.assigned_to || null,
            employee_name: 'Customer',
            direction: 'incoming',
            from_phone: normalized,
            wa_message_id: msg.id,
            message_type: msg.type === 'text' ? 'text' : 'media',
            body: textBody.slice(0, 4096),
            status: 'received',
          },
          { onConflict: 'wa_message_id' }
        );

        // Honour STOP / UNSUBSCRIBE opt-out immediately
        if (matchedLead && /^(stop|unsubscribe|opt\s*out)$/i.test(textBody)) {
          await svc
            .from('leads')
            .update({ whatsapp_opt_in: false, whatsapp_opted_out_at: nowIso })
            .eq('id', matchedLead.id);
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
