import { NextResponse } from 'next/server';
import { createServiceSupabase, getCashfreeConfig, isServiceSupabaseConfigured } from '@/lib/cashfree';
import type { PaymentRecord, PaymentSummary } from '@/lib/payment-types';
import { createUserSupabase, isMissingRpcError, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const from = url.searchParams.get('from')?.trim() || '';
  const to = url.searchParams.get('to')?.trim() || '';
  const statusFilter = url.searchParams.get('status')?.trim().toUpperCase() || 'ALL';
  const customerFilter = url.searchParams.get('customer')?.trim().toLowerCase() || '';
  const orderIdFilter = url.searchParams.get('order_id')?.trim().toLowerCase() || '';
  const purposeFilter = url.searchParams.get('purpose')?.trim() || 'ALL';
  const detailOrderId = url.searchParams.get('detail_order_id')?.trim() || '';

  const db = createUserSupabase(auth.session.sb_at) || createServiceSupabase();
  if (!db) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  if (detailOrderId) {
    const [auditRes, webhookRes] = await Promise.all([
      db.from('payment_audit_logs').select('*').eq('order_id', detailOrderId).order('created_at', { ascending: false }).limit(50),
      db
        .from('payment_webhook_events')
        .select('id, event_type, order_id, cf_payment_id, signature_valid, processed, processing_error, received_at, processed_at')
        .eq('order_id', detailOrderId)
        .order('received_at', { ascending: false })
        .limit(50),
    ]);
    return NextResponse.json({
      audit_logs: auditRes.error ? [] : auditRes.data || [],
      webhook_events: webhookRes.error ? [] : webhookRes.data || [],
    });
  }

  const cfg = getCashfreeConfig();
  const { data: rows, error } = await db
    .from('payment_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    const migrationMissing =
      isMissingRpcError(error) || /does not exist|schema cache|column .* does not exist/i.test(error.message || '');
    return NextResponse.json({
      migration_required: migrationMissing,
      gateway_configured: cfg.configured,
      service_role_configured: isServiceSupabaseConfigured(),
      environment: cfg.environment,
      summary: {
        total_transactions: 0,
        successful_payments: 0,
        failed_payments: 0,
        pending_payments: 0,
        total_collected: 0,
        total_refunds: 0,
        today_collections: 0,
        monthly_collections: 0,
      },
      payments: [],
      error: migrationMissing ? undefined : error.message,
    });
  }

  const all = (rows || []) as PaymentRecord[];

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStr = now.toISOString().slice(0, 7);

  const summary: PaymentSummary = {
    total_transactions: all.length,
    successful_payments: 0,
    failed_payments: 0,
    pending_payments: 0,
    total_collected: 0,
    total_refunds: 0,
    today_collections: 0,
    monthly_collections: 0,
  };

  for (const p of all) {
    const amt = Number(p.amount || 0);
    const ts = p.payment_timestamp || p.server_verified_at || p.created_at || '';
    const dateKey = ts.slice(0, 10);
    const monthKey = ts.slice(0, 7);

    if (p.status === 'SUCCESS') {
      summary.successful_payments += 1;
      summary.total_collected += amt;
      if (dateKey === todayStr) summary.today_collections += amt;
      if (monthKey === monthStr) summary.monthly_collections += amt;
    } else if (p.status === 'REFUNDED') {
      summary.total_refunds += Number(p.refund_amount ?? amt);
    } else if (p.status === 'FAILED' || p.status === 'CANCELLED') {
      summary.failed_payments += 1;
    } else {
      summary.pending_payments += 1;
    }
  }

  const filtered = all.filter((p) => {
    const day = (p.created_at || '').slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (purposeFilter !== 'ALL' && p.payment_purpose !== purposeFilter) return false;
    if (orderIdFilter && !(p.order_id || '').toLowerCase().includes(orderIdFilter)) return false;
    if (customerFilter) {
      const hay = `${p.customer_name || ''} ${p.customer_email || ''} ${p.customer_mobile || ''}`.toLowerCase();
      if (!hay.includes(customerFilter)) return false;
    }
    return true;
  });

  return NextResponse.json({
    migration_required: false,
    gateway_configured: cfg.configured,
    service_role_configured: isServiceSupabaseConfigured(),
    environment: cfg.environment,
    summary,
    payments: filtered,
  });
}
