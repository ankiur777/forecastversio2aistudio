import { NextResponse } from 'next/server';
import {
  createAnonSupabase,
  getSessionFromRequest,
  isMissingRpcError,
  toPublicUser,
} from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const supabase = createAnonSupabase();
  let dbSetupRequired = false;
  let adminInitialized = true;

  if (!supabase) {
    return NextResponse.json({
      user: null,
      db_setup_required: true,
      admin_initialized: false,
      error: 'Database is not configured.',
    });
  }

  const initRes = await supabase.rpc('vf_admin_initialized');
  if (initRes.error) {
    if (isMissingRpcError(initRes.error)) {
      dbSetupRequired = true;
      adminInitialized = false;
    }
  } else {
    adminInitialized = Boolean(initRes.data);
  }

  const session = getSessionFromRequest(req);
  return NextResponse.json({
    user: session ? toPublicUser(session) : null,
    db_setup_required: dbSetupRequired,
    admin_initialized: adminInitialized,
  });
}
