import { NextResponse } from 'next/server';
import { getCashfreeConfig, getServiceRoleKeyStatus, isServiceSupabaseConfigured } from '@/lib/cashfree';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const cfg = getCashfreeConfig();
  const dbReady = isServiceSupabaseConfigured();
  const serviceKeyStatus = getServiceRoleKeyStatus();
  const databaseWriteReady = dbReady && serviceKeyStatus !== 'anon_or_publishable';
  return NextResponse.json(
    {
      configured: cfg.configured && databaseWriteReady,
      cashfree_configured: cfg.configured,
      database_write_configured: databaseWriteReady,
      environment: cfg.environment,
      api_version: cfg.apiVersion,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  );
}
