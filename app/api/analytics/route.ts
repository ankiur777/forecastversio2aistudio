import { NextResponse } from 'next/server';
import { loadAnalyticsPayload, parseAnalyticsFilters } from '@/lib/analytics-data';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const filters = parseAnalyticsFilters(new URL(req.url));
  const result = await loadAnalyticsPayload(auth.session, filters);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json(result.data);
}
