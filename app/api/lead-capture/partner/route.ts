import { NextResponse } from 'next/server';
import {
  applyFieldMapping,
  checkPublicRateLimit,
  getLeadIntegrationConfig,
  hashApiKey,
  ingestCapturedLead,
  timingSafeEqualStr,
} from '@/lib/lead-capture-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  if (!checkPublicRateLimit(ip, 120, 600_000)) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }

  const providedKey =
    req.headers.get('x-api-key')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';

  if (!providedKey) {
    return NextResponse.json({ error: 'API key required (x-api-key header).' }, { status: 401 });
  }

  const cfg = await getLeadIntegrationConfig('partner');
  const providedHash = hashApiKey(providedKey);
  const validDbKey = Boolean(cfg.apiKeyHash && timingSafeEqualStr(providedHash, cfg.apiKeyHash));
  const validEnvKey = Boolean(cfg.appSecret && timingSafeEqualStr(providedKey, cfg.appSecret));

  if (!validDbKey && !validEnvKey) {
    return NextResponse.json({ error: 'Invalid Partner API key.' }, { status: 401 });
  }
  if (!cfg.isEnabled) {
    return NextResponse.json({ error: 'Partner Lead API integration is disabled.' }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });

  const mapped = applyFieldMapping(body, {});
  const partnerName = String(body.partner_name || body.source || 'Partner Reference').trim().slice(0, 80);

  const result = await ingestCapturedLead({
    provider: 'partner',
    idempotencyKey:
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim()
        ? `partner:${body.idempotency_key.trim()}`
        : body.external_lead_id
          ? `partner:${String(body.external_lead_id)}`
          : null,
    ...mapped,
    leadSource: partnerName,
    campaignName: body.campaign_name ? String(body.campaign_name) : null,
    campaignId: body.campaign_id ? String(body.campaign_id) : null,
    externalLeadId: body.external_lead_id ? String(body.external_lead_id) : null,
    consentGiven: body.consent_given !== false,
    notes: body.notes ? String(body.notes) : null,
    ipAddress: ip,
    rawPayload: body,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message || 'Could not process partner lead.' }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    status: result.status,
    lead_id: result.leadId,
  });
}
