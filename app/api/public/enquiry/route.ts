import { NextResponse } from 'next/server';
import { createAnonSupabase, isMissingRpcError } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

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
      return NextResponse.json({ error: 'Run supabase/migrations/20261221020000_saas_platform_schema.sql in Supabase SQL Editor to activate enquiry submissions.', setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, reference_id: data?.id ? String(data.id).slice(0, 8).toUpperCase() : 'RECEIVED' });
}
