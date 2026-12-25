import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import {
  applyFieldMapping,
  getLeadIntegrationConfig,
  ingestCapturedLead,
  timingSafeEqualStr,
} from '@/lib/lead-capture-server';
import { checkRateLimit, getClientIp, rateLimitResponse, readBoundedTextBody } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type GoogleLeadPayload = {
  lead_id?: string;
  google_key?: string;
  campaign_id?: string | number;
  adgroup_id?: string | number;
  creative_id?: string | number;
  form_id?: string | number;
  is_test?: boolean;
  user_column_data?: Array<{
    column_id?: string;
    column_name?: string;
    string_value?: string;
  }>;
};

export async function POST(req: Request) {
  const limit = checkRateLimit('lead_capture:google', getClientIp(req), 90, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit);

  const bounded = await readBoundedTextBody(req, 128 * 1024);
  if (!bounded.ok) return bounded.response;

  let body: GoogleLeadPayload | null = null;
  try {
    body = JSON.parse(bounded.text) as GoogleLeadPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  if (!body) return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });

  const cfg = await getLeadIntegrationConfig('google');
  const expectedKey = cfg.appSecret || cfg.accessToken;
  if (!expectedKey || !timingSafeEqualStr(body.google_key || req.headers.get('x-google-key'), expectedKey)) {
    return NextResponse.json({ error: 'Invalid Google Ads webhook key.' }, { status: 401 });
  }

  if (!cfg.isEnabled) {
    return NextResponse.json({ ok: true, skipped: 'Google Ads lead capture is disabled.' });
  }

  const rawFields: Record<string, unknown> = {};
  for (const col of body.user_column_data || []) {
    const key = col.column_id || col.column_name;
    if (key && col.string_value !== undefined) {
      rawFields[key] = col.string_value;
    }
  }

  const svc = createServiceSupabase();
  const formId = body.form_id ? String(body.form_id) : '';
  const formMapping =
    svc && formId
      ? (await svc.from('lead_form_mappings').select('*').eq('provider', 'google').eq('form_id', formId).maybeSingle()).data
      : null;

  if (formMapping && formMapping.is_enabled === false) {
    return NextResponse.json({ ok: true, skipped: 'Form mapping disabled.' });
  }

  const mapped = applyFieldMapping(
    rawFields,
    (formMapping?.field_map as Record<string, string> | undefined) || {
      FULL_NAME: 'customerName',
      FIRST_NAME: 'customerName',
      PHONE_NUMBER: 'mobile',
      EMAIL: 'email',
      CITY: 'city',
      REGION: 'state',
      POSTAL_CODE: 'pincode',
    }
  );

  const result = await ingestCapturedLead({
    provider: 'google',
    idempotencyKey: body.lead_id ? `google:${body.lead_id}` : null,
    ...mapped,
    loanCategory: mapped.loanCategory || (formMapping?.default_loan_category as string | undefined) || 'Personal Loan',
    leadSource: (formMapping?.default_lead_source as string | undefined) || 'Google Ads',
    campaignId: body.campaign_id ? String(body.campaign_id) : null,
    adSetId: body.adgroup_id ? String(body.adgroup_id) : null,
    adId: body.creative_id ? String(body.creative_id) : null,
    externalLeadId: body.lead_id ? String(body.lead_id) : null,
    externalFormId: formId || null,
    utmSource: 'google',
    utmMedium: 'cpc',
    consentGiven: true,
    rawPayload: body as unknown as Record<string, unknown>,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message || 'Lead processing failed.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, status: result.status, lead_id: result.leadId });
}
