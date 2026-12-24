import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { checkPublicRateLimit, hashIp, ingestCapturedLead } from '@/lib/lead-capture-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';

  if (!checkPublicRateLimit(ip, 30, 600_000)) {
    return NextResponse.json({ error: 'Too many submissions. Please try again later.' }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  // Honeypot spam protection (bots fill hidden "website_url" field)
  if (typeof body.website_url === 'string' && body.website_url.trim().length > 0) {
    const svc = createServiceSupabase();
    if (svc) {
      await svc.from('lead_capture_events').insert({
        provider: 'website',
        event_type: 'honeypot_triggered',
        status: 'spam_blocked',
        ip_hash: hashIp(ip),
        payload: { blocked: true },
      });
    }
    return NextResponse.json({ ok: true, reference_id: 'RECEIVED' });
  }

  const customerName = String(body.customer_name || body.full_name || body.name || '').trim();
  const mobile = String(body.mobile || body.phone || '').trim();
  const email = String(body.email || '').trim();
  if (!customerName || (!mobile && !email)) {
    return NextResponse.json({ error: 'Customer name and mobile number (or email) are required.' }, { status: 400 });
  }

  const isLanding = body.provider === 'landing_page' || Boolean(body.landing_page && body.utm_campaign);
  const result = await ingestCapturedLead({
    provider: isLanding ? 'landing_page' : 'website',
    idempotencyKey: typeof body.idempotency_key === 'string' ? body.idempotency_key : null,
    customerName,
    mobile,
    email,
    city: body.city ? String(body.city) : null,
    state: body.state ? String(body.state) : null,
    pincode: body.pincode ? String(body.pincode) : null,
    loanCategory: body.loan_category ? String(body.loan_category) : 'Personal Loan',
    requiredLoanAmount: body.required_loan_amount as number | string | null,
    employmentType: body.employment_type ? String(body.employment_type) : null,
    monthlyIncome: body.monthly_income as number | string | null,
    leadSource: body.lead_source ? String(body.lead_source) : isLanding ? 'Landing Page' : 'Website',
    campaignName: body.campaign_name ? String(body.campaign_name) : null,
    campaignId: body.campaign_id ? String(body.campaign_id) : null,
    landingPage: body.landing_page ? String(body.landing_page) : req.headers.get('referer'),
    utmSource: body.utm_source ? String(body.utm_source) : null,
    utmMedium: body.utm_medium ? String(body.utm_medium) : null,
    utmCampaign: body.utm_campaign ? String(body.utm_campaign) : null,
    consentGiven: body.consent_given !== false,
    notes: body.message || body.notes ? String(body.message || body.notes) : null,
    ipAddress: ip,
    rawPayload: {
      customer_name: customerName,
      city: body.city || null,
      loan_category: body.loan_category || null,
      required_loan_amount: body.required_loan_amount || null,
      utm_source: body.utm_source || null,
      utm_medium: body.utm_medium || null,
      utm_campaign: body.utm_campaign || null,
    },
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message || 'Could not capture enquiry.' }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    status: result.status,
    reference_id: result.leadId ? result.leadId.slice(0, 8).toUpperCase() : 'RECEIVED',
  });
}
