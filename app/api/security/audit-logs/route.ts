import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { checkRateLimit, rateLimitResponse, safeErrorMessage } from '@/lib/security';
import { createUserSupabase, isMissingRpcError, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('security:audit_logs', auth.session.uid, 60, 5 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit);

  const url = new URL(req.url);
  const resultFilter = (url.searchParams.get('result') || 'all').trim().toLowerCase();
  const actionFilter = (url.searchParams.get('action') || '').trim().slice(0, 80);
  const search = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 100);
  const pageSize = Math.min(200, Math.max(10, Number(url.searchParams.get('limit')) || 100));
  const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);

  const db = createUserSupabase(auth.session.sb_at) || createServiceSupabase();
  if (!db) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  let query = db
    .from('security_audit_logs')
    .select(
      'id, actor_email, actor_role, action, resource_type, resource_id, result, ip_address, user_agent, metadata, created_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (['success', 'failure', 'blocked'].includes(resultFilter)) {
    query = query.eq('result', resultFilter);
  }
  if (actionFilter && actionFilter !== 'all') {
    query = query.eq('action', actionFilter);
  }

  const { data, error, count } = await query;

  if (error) {
    if (isMissingRpcError(error) || /does not exist|schema cache/i.test(error.message || '')) {
      return NextResponse.json({
        migration_pending: true,
        logs: [],
        total: 0,
      });
    }
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Could not load security activity.') },
      { status: 400 }
    );
  }

  let rows = (data || []) as Array<Record<string, unknown>>;
  if (search) {
    rows = rows.filter((r) => {
      const hay = `${r.actor_email || ''} ${r.action || ''} ${r.resource_type || ''} ${r.resource_id || ''} ${r.ip_address || ''}`.toLowerCase();
      return hay.includes(search);
    });
  }

  // Also fetch recent summary counts from the loaded window
  const failed24hCutoff = Date.now() - 24 * 60 * 60 * 1000;
  let failedLogins24h = 0;
  let blockedEvents24h = 0;
  let exports24h = 0;
  for (const r of rows) {
    const ts = r.created_at ? new Date(String(r.created_at)).getTime() : 0;
    if (ts >= failed24hCutoff) {
      if (r.action === 'auth.login' && r.result !== 'success') failedLogins24h += 1;
      if (r.result === 'blocked') blockedEvents24h += 1;
      if (String(r.action || '').endsWith('.export')) exports24h += 1;
    }
  }

  return NextResponse.json({
    migration_pending: false,
    logs: rows,
    total: typeof count === 'number' ? count : rows.length,
    summary: {
      failed_logins_24h: failedLogins24h,
      blocked_events_24h: blockedEvents24h,
      exports_24h: exports24h,
    },
  });
}
