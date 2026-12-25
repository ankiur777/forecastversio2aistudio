import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  createServiceSupabase,
  getCashfreeConfig,
  syncOrderWithCashfree,
  verifyCashfreeWebhookSignature,
} from '@/lib/cashfree';

import { readBoundedTextBody } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CashfreeWebhookPayload = {
  type?: string;
  event?: string;
  data?: {
    order?: { order_id?: string };
    payment?: { cf_payment_id?: string | number; payment_status?: string };
    refund?: { order_id?: string; cf_payment_id?: string | number; refund_status?: string };
  };
};

export async function POST(req: Request) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return NextResponse.json({ error: 'Cashfree webhook secret not configured.' }, { status: 503 });
  }

  // Must read exact raw text BEFORE parsing JSON for valid HMAC-SHA256 verification
  const bounded = await readBoundedTextBody(req, 256 * 1024);
  if (!bounded.ok) return bounded.response;
  const rawBody = bounded.text;
  const signature = req.headers.get('x-webhook-signature');
  const timestamp = req.headers.get('x-webhook-timestamp');
  const idempotencyHeader = req.headers.get('x-idempotency-key');

  const signatureValid = verifyCashfreeWebhookSignature(rawBody, timestamp, signature, cfg.webhookSecret);

  const eventKey =
    idempotencyHeader?.trim() ||
    crypto.createHash('sha256').update(`${timestamp || ''}:${rawBody}`).digest('hex');

  let payload: CashfreeWebhookPayload = {};
  try {
    payload = rawBody ? (JSON.parse(rawBody) as CashfreeWebhookPayload) : {};
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const eventType = String(payload.type || payload.event || 'UNKNOWN_WEBHOOK');
  const orderId =
    payload.data?.order?.order_id ||
    payload.data?.refund?.order_id ||
    null;
  const cfPaymentId =
    payload.data?.payment?.cf_payment_id !== undefined
      ? String(payload.data.payment.cf_payment_id)
      : payload.data?.refund?.cf_payment_id !== undefined
        ? String(payload.data.refund.cf_payment_id)
        : null;

  const adminDb = createServiceSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service role not configured.' }, { status: 503 });
  }

  // Log & reject invalid signatures immediately without updating payment records
  if (!signatureValid) {
    await adminDb.from('payment_webhook_events').insert({
      event_key: `invalid_${crypto.randomUUID()}`,
      event_type: eventType,
      order_id: orderId,
      cf_payment_id: cfPaymentId,
      signature_valid: false,
      webhook_timestamp: timestamp,
      processed: false,
      processing_error: 'Invalid Cashfree webhook signature',
      payload,
    });
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  // Idempotent insert: duplicate deliveries hit UNIQUE(event_key) and return 200 safely
  const { data: eventRow, error: dupErr } = await adminDb
    .from('payment_webhook_events')
    .insert({
      event_key: eventKey,
      event_type: eventType,
      order_id: orderId,
      cf_payment_id: cfPaymentId,
      signature_valid: true,
      webhook_timestamp: timestamp,
      processed: false,
      payload,
    })
    .select('id')
    .single();

  if (dupErr) {
    if (dupErr.code === '23505') {
      return NextResponse.json({ received: true, duplicate: true });
    }
    return NextResponse.json({ error: 'Failed to log webhook event.' }, { status: 500 });
  }

  if (!orderId) {
    await adminDb
      .from('payment_webhook_events')
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq('id', eventRow.id);
    return NextResponse.json({ received: true, ignored: true });
  }

  // Always cross-verify authoritatively with Cashfree's backend API before modifying payment state
  const syncRes = await syncOrderWithCashfree(adminDb, orderId, {
    actor: 'cashfree_webhook',
    fromWebhook: true,
    webhookEventType: eventType,
  });

  await adminDb
    .from('payment_webhook_events')
    .update({
      processed: syncRes.ok,
      processing_error: syncRes.ok ? null : syncRes.error,
      processed_at: new Date().toISOString(),
    })
    .eq('id', eventRow.id);

  if (!syncRes.ok && syncRes.status !== 404) {
    return NextResponse.json({ error: syncRes.error }, { status: 500 });
  }

  return NextResponse.json({ received: true, event_type: eventType, order_id: orderId });
}
