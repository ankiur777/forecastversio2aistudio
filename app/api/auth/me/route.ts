import { NextResponse } from 'next/server';
import {
  clearSessionCookie,
  createAnonSupabase,
  createUserSupabase,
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
  if (!session) {
    return NextResponse.json({
      user: null,
      db_setup_required: dbSetupRequired,
      admin_initialized: adminInitialized,
    });
  }

  // Live session check against DB: immediately revoke deactivated/suspended accounts
  const userSb = createUserSupabase(session.sb_at);
  if (userSb && !dbSetupRequired) {
    const profileRes = await userSb.rpc('vf_get_my_profile');
    if (!profileRes.error) {
      const profile = Array.isArray(profileRes.data) ? profileRes.data[0] : profileRes.data;
      if (
        profile &&
        (profile.account_status === 'Inactive' || profile.account_status === 'Suspended')
      ) {
        const res = NextResponse.json({
          user: null,
          db_setup_required: dbSetupRequired,
          admin_initialized: adminInitialized,
          revoked: true,
        });
        clearSessionCookie(res);
        return res;
      }
      if (profile && profile.role) {
        return NextResponse.json({
          user: {
            ...toPublicUser(session),
            role: profile.role,
            must_change_password: Boolean(profile.must_change_password),
          },
          db_setup_required: dbSetupRequired,
          admin_initialized: adminInitialized,
        });
      }
    } else if (profileRes.error.code === 'PGRST301' || /jwt expired|invalid jwt/i.test(profileRes.error.message || '')) {
      const res = NextResponse.json({
        user: null,
        db_setup_required: dbSetupRequired,
        admin_initialized: adminInitialized,
      });
      clearSessionCookie(res);
      return res;
    }
  }

  return NextResponse.json({
    user: toPublicUser(session),
    db_setup_required: dbSetupRequired,
    admin_initialized: adminInitialized,
  });
}
