import { NextResponse } from 'next/server';
import { createAnonSupabase, isMissingRpcError } from '@/lib/server-auth';
import { DEFAULT_PLAN_DEFINITIONS } from '@/lib/saas-types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const sb = createAnonSupabase();
  if (!sb) return NextResponse.json({ plans: DEFAULT_PLAN_DEFINITIONS, source: 'defaults' });

  const { data, error } = await sb.from('subscription_plans').select('*').eq('is_active', true).order('sort_order', { ascending: true });
  if (error || !data || data.length === 0) {
    if (error && !isMissingRpcError(error) && !/does not exist|schema cache/i.test(error.message || '')) {
      console.error('plans query error:', error.message);
    }
    return NextResponse.json({ plans: DEFAULT_PLAN_DEFINITIONS, source: 'defaults' });
  }

  const plans = data.map((p) => ({
    ...p,
    monthly_price: p.monthly_price === null ? null : Number(p.monthly_price),
    annual_price: p.annual_price === null ? null : Number(p.annual_price),
    gst_pct: Number(p.gst_pct ?? 18),
    trial_days: Number(p.trial_days ?? 14),
    features: Array.isArray(p.features) ? p.features : [],
  }));
  return NextResponse.json({ plans, source: 'database' });
}
