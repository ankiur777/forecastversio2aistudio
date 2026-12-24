import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import {
  applyFieldMapping,
  getLeadIntegrationConfig,
  ingestCapturedLead,
  timingSafeEqualStr,
} from '@/lib/lead-capture-server';
import { verifyMetaWebhookSignature } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Meta Lead Ads Webhook Verification
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  const cfg = await getLeadIntegrationConfig('meta');
  if (mode === 'subscribe' && cfg.webhookVerifyToken && timingSafeEqualStr(token, cfg.webhookVerifyToken) && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return NextResponse.json({ error: 'Meta Lead Ads webhook verification failed.' }, { status: 403 });
}

type MetaLeadChange = {
  field?: string;
  value?: {
    leadgen_id?: string;
    page_id?: string;
    form_id?: string;
    ad_id?: string;
    adgroup_id?: string;
    campaign_id?: string;
    created_time?: number;
  };
};

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-hub-signature-256');
  const cfg = await getLeadIntegrationConfig('meta');

  // Strict HMAC-SHA256 verification (fail closed)
  if (!cfg.appSecret || !verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)) {
    return NextResponse.json({ error: 'Invalid Meta webhook signature.' }, { status: 401 });
  }

  let body: { object?: string; entry?: Array<{ id?: string; changes?: MetaLeadChange[] }> };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!cfg.isEnabled) {
    return NextResponse.json({ ok: true, skipped: 'Meta Lead Ads integration disabled.' });
  }

  const svc = createServiceSupabase();
  if (!svc) return NextResponse.json({ ok: true, skipped: 'Database unavailable.' });

  let processed = 0;
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field && change.field !== 'leadgen') continue;
      const v = change.value;
      if (!v?.leadgen_id) continue;

      const formId = v.form_id || '';
      const pageId = v.page_id || entry.id || '';

      // Check form-level enable/disable and mapping
      const { data: formMapping } = formId
        ? await svc
            .from('lead_form_mappings')
            .select('*')
            .eq('provider', 'meta')
            .eq('form_id', formId)
            .maybeSingle()
        : { data: null };

      if (formMapping && formMapping.is_enabled === false) {
        continue;
      }

      // Fetch real lead field values from Meta Graph API (server-side only)
      const rawFields: Record<string, unknown> = {};
      let platformSource = 'Facebook Ads';
      let campaignName: string | null = null;
      let campaignId: string | null = v.campaign_id || null;
      let adSetId: string | null = v.adgroup_id || null;
      let adId: string | null = v.ad_id || null;

      if (cfg.accessToken) {
        try {
          const graphRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(v.leadgen_id)}?fields=field_data,platform,campaign_id,campaign_name,adset_id,ad_id,created_time,form_id`,
            { headers: { Authorization: `Bearer ${cfg.accessToken}` } }
          );
          const graphJson = (await graphRes.json().catch(() => ({}))) as {
            field_data?: Array<{ name?: string; values?: string[] }>;
            platform?: string;
            campaign_name?: string;
            campaign_id?: string;
            adset_id?: string;
            ad_id?: string;
            error?: { message?: string };
          };
          if (!graphRes.ok) {
            await svc.from('lead_capture_events').insert({
              provider: 'meta',
              idempotency_key: `meta:${v.leadgen_id}`,
              external_lead_id: v.leadgen_id,
              status: 'failed',
              payload: v as Record<string, unknown>,
              error_message: graphJson?.error?.message || `Meta Graph API error (${graphRes.status})`,
            });
            continue;
          }
          for (const fd of graphJson.field_data || []) {
            if (fd.name && Array.isArray(fd.values) && fd.values.length > 0) {
              rawFields[fd.name] = fd.values[0];
            }
          }
          if (graphJson.platform?.toLowerCase() === 'ig') platformSource = 'Instagram Ads';
          campaignName = graphJson.campaign_name || null;
          campaignId = graphJson.campaign_id || campaignId;
          adSetId = graphJson.adset_id || adSetId;
          adId = graphJson.ad_id || adId;
        } catch (err) {
          await svc.from('lead_capture_events').insert({
            provider: 'meta',
            idempotency_key: `meta:${v.leadgen_id}`,
            external_lead_id: v.leadgen_id,
            status: 'failed',
            payload: v as Record<string, unknown>,
            error_message: err instanceof Error ? err.message : 'Meta Graph API fetch failed.',
          });
          continue;
        }
      } else {
        await svc.from('lead_capture_events').insert({
          provider: 'meta',
          idempotency_key: `meta:${v.leadgen_id}`,
          external_lead_id: v.leadgen_id,
          status: 'failed',
          payload: v as Record<string, unknown>,
          error_message: 'Meta access token not configured on server; configure under Lead Integrations.',
        });
        continue;
      }

      const mapped = applyFieldMapping(
        rawFields,
        (formMapping?.field_map as Record<string, string> | undefined) || {}
      );

      await ingestCapturedLead({
        provider: 'meta',
        idempotencyKey: `meta:${v.leadgen_id}`,
        ...mapped,
        loanCategory: mapped.loanCategory || (formMapping?.default_loan_category as string | undefined) || 'Personal Loan',
        leadSource: (formMapping?.default_lead_source as string | undefined) || platformSource,
        campaignName,
        campaignId,
        adSetId,
        adId,
        externalLeadId: v.leadgen_id,
        externalPageId: pageId,
        externalFormId: formId,
        utmSource: platformSource === 'Instagram Ads' ? 'instagram' : 'facebook',
        utmMedium: 'paid_social',
        utmCampaign: campaignName,
        consentGiven: true,
        submittedAt: v.created_time ? new Date(v.created_time * 1000).toISOString() : undefined,
        rawPayload: { meta: v, fields: rawFields },
      });
      processed += 1;
    }
  }

  return NextResponse.json({ ok: true, processed });
}
