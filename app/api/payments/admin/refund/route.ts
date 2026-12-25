import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  cashfreeCreateRefund,
  createServiceSupabase,
  getCashfreeConfig,
  writePaymentAudit,
} from '@/lib/cashfree';
import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
} from '@/lib/security';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('payments:refund', auth.session.uid, 15, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit);

  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return NextResponse.json({ error: 'Cashfree credentials are not configured on the server.' }, { status: 503 });
  }

  const adminDb = createServiceSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY is required to process refunds.' }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const orderId = typeof body?.order_id === 'string' ? body.order_id.trim() : '';
  const refundAmountRaw = Number(body?.refund_amount);
  const refundNote = typeof body?.refund_note === 'string' ? body.refund_note.trim() : 'Admin initiated refund';

  if (!orderId || !/^[a-zA-Z0-9_-]{6,64}$/.test(orderId)) {
    return NextResponse.json({ error: 'Valid order ID is required.' }, { status: 400 });
  }

  const { data: payment } = await adminDb
    .from('payment_transactions')
    .select('id, order_id, amount, status, refund_amount')
    .eq('order_id', orderId)
    .maybeSingle();

  if (!payment) {
    return NextResponse.json({ error: 'Payment order not found.' }, { status: 404 });
  }
  if (payment.status !== 'SUCCESS') {
    return NextResponse.json({ error: 'Only verified successful payments can be refunded.' }, { status: 400 });
  }

  const maxRefundable = Number(payment.amount || 0) - Number(payment.refund_amount || 0);
  const refundAmount = Number.isFinite(refundAmountRaw) && refundAmountRaw > 0 ? Math.round(refundAmountRaw * 100) / 100 : maxRefundable;

  if (refundAmount <= 0 || refundAmount > maxRefundable + 0.01) {
    return NextResponse.json(
      { error: `Refund amount must be between INR 1 and INR ${maxRefundable.toFixed(2)}.` },
      { status: 400 }
    );
  }

  const refundId = `REF_${Date.now().toString(36).toUpperCase()}_${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const cfRes = await cashfreeCreateRefund({
    orderId,
    refundId,
    refundAmount,
    refundNote,
  });

  if (!cfRes.ok) {
    return NextResponse.json({ error: cfRes.error }, { status: 502 });
  }

  const nowIso = new Date().toISOString();
  const statusFromCf = (cfRes.data.refund_status || 'PENDING').toUpperCase();
  const isFullSuccess = statusFromCf === 'SUCCESS' && refundAmount >= maxRefundable - 0.01;

  await adminDb
    .from('payment_transactions')
    .update({
      refund_id: refundId,
      refund_amount: Number(payment.refund_amount || 0) + refundAmount,
      refund_status: statusFromCf,
      refund_arn: cfRes.data.refund_arn || null,
      refunded_at: isFullSuccess ? nowIso : null,
      ...(isFullSuccess ? { status: 'REFUNDED' } : {}),
      refund_details: cfRes.data as unknown as Record<string, unknown>,
      updated_at: nowIso,
    })
    .eq('id', payment.id);

  await writePaymentAudit(adminDb, {
    paymentId: payment.id,
    orderId,
    event: 'refund_initiated',
    oldStatus: payment.status,
    newStatus: isFullSuccess ? 'REFUNDED' : payment.status,
    actor: auth.session.login_id,
    details: { refund_id: refundId, refund_amount: refundAmount, refund_status: statusFromCf, note: refundNote },
  });

  await logSecurityEvent({
    db: adminDb,
    actorUserId: auth.session.uid,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: 'payment.refund',
    resourceType: 'payment_transaction',
    resourceId: orderId,
    result: 'success',
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
    metadata: { refund_id: refundId, refund_amount: refundAmount, refund_status: statusFromCf },
  });

  return NextResponse.json({ ok: true, refund_id: refundId, refund_status: statusFromCf, refund_amount: refundAmount });
}
