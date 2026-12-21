import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [m, l, c, d, a, k] = await Promise.all([
    sb.from('team_members').select('*').order('name'),
    sb.from('leads').select('id, assigned_to, status, created_at, required_loan_amount').eq('is_archived', false).limit(2000),
    sb.from('call_logs').select('id, lead_id, call_date, outcome').gte('call_date', new Date(Date.now() - 370 * 864e5).toISOString().slice(0, 10)).limit(5000),
    sb.from('customer_documents').select('id, lead_id, created_at').limit(5000),
    sb.from('loan_applications').select('id, lead_id, application_status, approved_amount, created_at').limit(5000),
    sb.from('commission_records').select('id, salesperson_id, expected_commission, approved_commission, paid_commission, status'),
  ]);

  if (m.error) {
    return NextResponse.json({ error: m.error.message }, { status: 400 });
  }

  return NextResponse.json({
    members: m.data || [],
    leads: l.data || [],
    calls: c.data || [],
    docs: d.data || [],
    apps: a.data || [],
    commissions: k.data || [],
  });
}
