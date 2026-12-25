import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse, safeErrorMessage } from '@/lib/security';
import { createAnonSupabase, isMissingRpcError } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit('public:enquiry', ip, 15, 10 * 60 * 1000);
  if (!limit.allowed) {
    return rateLimitResponse(limit, 'Too many submissions. Please wait a few minutes and try again.');
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  // Honeypot spam protection
  if (typeof body.website_url === 'string' && body.website_url.trim().length > 0) {
    return NextResponse.json({ ok: true, reference_id: 'RECEIVED' });
  }

  const enquiryType = String(body.enquiry_type || 'contact');
  if (!['contact', 'demo', 'support'].includes(enquiryType)) return NextResponse.json({ error: 'Invalid enquiry type.' }, { status: 400 });

  const fullName = String(body.full_name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  if (!fullName || fullName.length > 120) return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });

  const sb = createAnonSupabase();
  if (!sb) return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });

  const { data, error } = await sb.from('public_enquiries').insert({
    enquiry_type: enquiryType, full_name: fullName, email,
    phone: body.phone ? String(body.phone).trim().slice(0, 20) : null,
    company_name: body.company_name ? String(body.company_name).trim().slice(0, 120) : null,
    team_size: body.team_size ? String(body.team_size).trim().slice(0, 60) : null,
    preferred_date: body.preferred_date ? String(body.preferred_date).slice(0, 10) : null,
    subject: body.subject ? String(body.subject).trim().slice(0, 160) : null,
    message: body.message ? String(body.message).trim().slice(0, 2000) : null,
    status: 'New',
  }).select('id').single();

  if (error) {
    if (isMissingRpcError(error) || /does not exist|schema cache/i.test(error.message || '')) {
      return NextResponse.json({ error: 'Enquiry submissions are temporarily unavailable.', setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: safeErrorMessage(error, 'Could not submit your enquiry.') }, { status: 400 });
  }
  // Mirror contact/demo enquiries into CRM leads automatically (non-blocking)
  if (enquiryType === 'contact' || enquiryType === 'demo') {
    const { ingestCapturedLead } = await import('@/lib/lead-capture-server');
    await ingestCapturedLead({
      provider: 'website',
      idempotencyKey: data?.id ? `public_enq:${String(data.id)}` : null,
      customerName: fullName,
      mobile: body.phone ? String(body.phone).trim() : null,
      email,
      leadSource: enquiryType === 'demo' ? 'Website Demo Form' : 'Website Contact Form',
      campaignName: body.campaign_name ? String(body.campaign_name) : null,
      utmSource: body.utm_source ? String(body.utm_source) : null,
      utmMedium: body.utm_medium ? String(body.utm_medium) : null,
      utmCampaign: body.utm_campaign ? String(body.utm_campaign) : null,
      notes: [body.subject, body.message].filter(Boolean).join(' — ').slice(0, 800) || null,
      consentGiven: true,
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, reference_id: data?.id ? String(data.id).slice(0, 8).toUpperCase() : 'RECEIVED' });
}
