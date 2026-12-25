import { NextResponse } from 'next/server';
import { getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security';
import {
  clearSessionCookie,
  createUserSupabase,
  getSessionFromRequest,
  verifyCsrf,
} from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const session = getSessionFromRequest(req);
  if (session) {
    const sb = createUserSupabase(session.sb_at);
    if (sb) {
      await logSecurityEvent({
        db: sb,
        actorUserId: session.uid,
        actorEmail: session.email,
        actorRole: session.role,
        action: 'auth.logout',
        resourceType: 'session',
        result: 'success',
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
      });
      await sb.auth.signOut().catch(() => {});
    }
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
