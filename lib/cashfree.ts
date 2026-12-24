import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { canTransitionPaymentStatus, type PaymentRecord, type PaymentStatus } from './payment-types';

function getSupabaseServiceEnv(): { url: string; serviceKey: string } {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, serviceKey };
}

export type CashfreeEnv = 'sandbox' | 'production';

export type CashfreeConfig = {
  appId: string;
  secretKey: string;
  webhookSecret: string;
  environment: CashfreeEnv;
  apiVersion: string;
  baseUrl: string;
  configured: boolean;
};

export function getCashfreeConfig(): CashfreeConfig {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.CASHFREE_WEBHOOK_SECRET || secretKey).trim();
  const rawEnv = (process.env.CASHFREE_ENVIRONMENT || 'sandbox').trim().toLowerCase();
  const environment: CashfreeEnv = rawEnv === 'production' || rawEnv === 'prod' ? 'production' : 'sandbox';
  const apiVersion = (process.env.CASHFREE_API_VERSION || '2025-01-01').trim();
  const baseUrl =
    environment === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  return {
    appId,
    secretKey,
    webhookSecret,
    environment,
    apiVersion,
    baseUrl,
    configured: Boolean(appId && secretKey),
  };
}

export function createServiceSupabase(): SupabaseClient | null {
  const { url, serviceKey } = getSupabaseServiceEnv();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as SupabaseClient;
}

export function isServiceSupabaseConfigured(): boolean {
  const { url, serviceKey } = getSupabaseServiceEnv();
  return Boolean(url && serviceKey);
}

export function getServiceRoleKeyStatus(): 'service_role' | 'anon_or_publishable' | 'missing' | 'unknown' {
  const { serviceKey } = getSupabaseServiceEnv();
  if (!serviceKey) return 'missing';
  if (serviceKey.startsWith('sb_secret_')) return 'service_role';
  if (serviceKey.startsWith('sb_publishable_')) return 'anon_or_publishable';
  const parts = serviceKey.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: string };
      if (payload?.role === 'service_role') return 'service_role';
      if (payload?.role === 'anon' || payload?.role === 'authenticated') return 'anon_or_publishable';
    } catch {
      return 'unknown';
    }
  }
  return 'unknown';
}

// Ephemeral fallback key keeps preview consistent in one process; configure SESSION_SECRET in production
const globalForPayKey = globalThis as unknown as { __vfPaymentTokenKey?: Buffer };

function getOrderTokenKey(): Buffer {
  const configured = (process.env.PAYMENT_TOKEN_SECRET || process.env.SESSION_SECRET || process.env.CASHFREE_SECRET_KEY || '').trim();
  if (configured.length >= 16) {
    return crypto.createHash('sha256').update(`vf-order-access:${configured}`).digest();
  }
  if (!globalForPayKey.__vfPaymentTokenKey) {
    globalForPayKey.__vfPaymentTokenKey = crypto.randomBytes(32);
  }
  return globalForPayKey.__vfPaymentTokenKey;
}

export function createOrderAccessToken(orderId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24 hours
  const payload = `${orderId}.${exp}`;
  const sig = crypto.createHmac('sha256', getOrderTokenKey()).update(payload).digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyOrderAccessToken(orderId: string, token: string | null | undefined): boolean {
  if (!orderId || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto.createHmac('sha256', getOrderTokenKey()).update(`${orderId}.${exp}`).digest('base64url');
  const a = Buffer.from(parts[1], 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestamp: string | null,
  signature: string | null,
  secretKey?: string
): boolean {
  const secret = (secretKey ?? getCashfreeConfig().webhookSecret).trim();
  if (!secret || !timestamp || !signature || !rawBody) return false;
  const computed = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}${rawBody}`)
    .digest('base64');
  const a = Buffer.from(signature.trim(), 'utf8');
  const b = Buffer.from(computed, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getAppOrigin(req: Request): string {
  const envOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envOrigin && /^https?:\/\//i.test(envOrigin)) return envOrigin;
  const fwdProto = (req.headers.get('x-forwarded-proto') || '').split(',')[0]?.trim();
  const fwdHost = (req.headers.get('x-forwarded-host') || '').split(',')[0]?.trim();
  const host = fwdHost || req.headers.get('host') || 'localhost:3000';
  const proto = fwdProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function generateOrderId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `VF_${ts}_${rand}`;
}

export function generateReceiptNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `VF-RCP-${datePart}-${rand}`;
}

function cashfreeHeaders(cfg: CashfreeConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-version': cfg.apiVersion,
    'x-client-id': cfg.appId,
    'x-client-secret': cfg.secretKey,
  };
}

export type CashfreeOrderResponse = {
  cf_order_id?: string | number;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: string;
  payment_session_id?: string;
  order_expiry_time?: string;
};

export type CashfreePaymentItem = {
  cf_payment_id?: string | number;
  payment_status?: string;
  payment_amount?: number;
  payment_currency?: string;
  payment_message?: string;
  payment_time?: string;
  bank_reference?: string | null;
  payment_group?: string | null;
  payment_method?: Record<string, unknown> | null;
  error_details?: { error_code?: string; error_description?: string; error_reason?: string } | null;
};

export type CashfreeRefundItem = {
  cf_refund_id?: string | number;
  cf_payment_id?: string | number;
  refund_id?: string;
  order_id?: string;
  refund_amount?: number;
  refund_currency?: string;
  refund_arn?: string | null;
  refund_status?: string;
  status_description?: string | null;
  processed_at?: string | null;
  created_at?: string | null;
  refund_note?: string | null;
};

async function cashfreeRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return { ok: false, status: 503, error: 'Cashfree credentials are not configured on the server.' };
  }
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    ...init,
    headers: { ...cashfreeHeaders(cfg), ...(init.headers || {}) },
    cache: 'no-store',
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | unknown[] | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const msg =
      parsed && !Array.isArray(parsed) && typeof parsed.message === 'string'
        ? parsed.message
        : `Cashfree API request failed (${res.status})`;
    return { ok: false, status: res.status, error: msg };
  }
  return { ok: true, data: parsed as T };
}

export async function cashfreeCreateOrder(input: {
  orderId: string;
  amount: number;
  currency?: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl?: string;
  orderNote?: string;
  orderTags?: Record<string, string>;
}) {
  const orderMeta: Record<string, string> = { return_url: input.returnUrl };
  if (input.notifyUrl && /^https:\/\//i.test(input.notifyUrl)) {
    orderMeta.notify_url = input.notifyUrl;
  }
  return cashfreeRequest<CashfreeOrderResponse>('/orders', {
    method: 'POST',
    body: JSON.stringify({
      order_id: input.orderId,
      order_amount: Number(input.amount.toFixed(2)),
      order_currency: input.currency || 'INR',
      customer_details: {
        customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'vf_customer',
        customer_name: input.customerName.slice(0, 100),
        customer_email: input.customerEmail.slice(0, 100),
        customer_phone: input.customerPhone.replace(/\D/g, '').slice(-10),
      },
      order_meta: orderMeta,
      order_note: (input.orderNote || 'Vidhata Finance Payment').slice(0, 200),
      ...(input.orderTags ? { order_tags: input.orderTags } : {}),
    }),
  });
}

export async function cashfreeGetOrder(orderId: string) {
  return cashfreeRequest<CashfreeOrderResponse>(`/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
}

export async function cashfreeGetOrderPayments(orderId: string) {
  return cashfreeRequest<CashfreePaymentItem[]>(`/orders/${encodeURIComponent(orderId)}/payments`, { method: 'GET' });
}

export async function cashfreeGetOrderRefunds(orderId: string) {
  return cashfreeRequest<CashfreeRefundItem[]>(`/orders/${encodeURIComponent(orderId)}/refunds`, { method: 'GET' });
}

export async function cashfreeCreateRefund(input: {
  orderId: string;
  refundId: string;
  refundAmount: number;
  refundNote?: string;
}) {
  return cashfreeRequest<CashfreeRefundItem>(`/orders/${encodeURIComponent(input.orderId)}/refunds`, {
    method: 'POST',
    body: JSON.stringify({
      refund_id: input.refundId,
      refund_amount: Number(input.refundAmount.toFixed(2)),
      refund_note: (input.refundNote || 'Admin initiated refund').slice(0, 200),
      refund_speed: 'STANDARD',
    }),
  });
}

function formatPaymentMethod(item: CashfreePaymentItem | undefined): string | null {
  if (!item) return null;
  const group = (item.payment_group || '').toLowerCase();
  const methodObj = item.payment_method || {};
  if (group === 'upi' || 'upi' in methodObj) return 'UPI';
  if (group === 'credit_card') return 'Credit Card';
  if (group === 'debit_card') return 'Debit Card';
  if ('card' in methodObj) {
    const card = methodObj.card as { card_type?: string; card_network?: string } | undefined;
    const t = card?.card_type ? `${card.card_type.toUpperCase()} Card` : 'Card';
    return card?.card_network ? `${t} (${card.card_network})` : t;
  }
  if (group === 'net_banking' || 'netbanking' in methodObj) return 'Net Banking';
  if (group === 'wallet' || 'app' in methodObj) return 'Wallet';
  if (item.payment_group) return item.payment_group.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return null;
}

export function deriveAuthoritativeState(
  cfOrder: CashfreeOrderResponse,
  cfPayments: CashfreePaymentItem[],
  cfRefunds: CashfreeRefundItem[],
  expectedAmount: number
): {
  status: PaymentStatus;
  cfPaymentId: string | null;
  bankReference: string | null;
  paymentMethod: string | null;
  paymentGroup: string | null;
  paymentMessage: string | null;
  failureReason: string | null;
  paymentTimestamp: string | null;
  refundId: string | null;
  refundAmount: number | null;
  refundStatus: string | null;
  refundArn: string | null;
  refundedAt: string | null;
  refundDetails: Record<string, unknown> | null;
  amountMismatch: boolean;
} {
  const successRefund = cfRefunds.find((r) => (r.refund_status || '').toUpperCase() === 'SUCCESS');
  const latestRefund = successRefund || cfRefunds[0] || null;
  const totalRefunded = cfRefunds
    .filter((r) => (r.refund_status || '').toUpperCase() === 'SUCCESS')
    .reduce((sum, r) => sum + Number(r.refund_amount || 0), 0);

  const sortedPayments = [...cfPayments].sort((a, b) => {
    const ta = a.payment_time ? new Date(a.payment_time).getTime() : 0;
    const tb = b.payment_time ? new Date(b.payment_time).getTime() : 0;
    return tb - ta;
  });

  const successPayment = sortedPayments.find((p) => (p.payment_status || '').toUpperCase() === 'SUCCESS');
  const pendingPayment = sortedPayments.find((p) => (p.payment_status || '').toUpperCase() === 'PENDING');
  const failedPayment = sortedPayments.find((p) => (p.payment_status || '').toUpperCase() === 'FAILED');
  const droppedPayment = sortedPayments.find((p) => (p.payment_status || '').toUpperCase() === 'USER_DROPPED');
  const chosen = successPayment || pendingPayment || failedPayment || droppedPayment || sortedPayments[0];

  const orderStatus = (cfOrder.order_status || '').toUpperCase();
  const orderAmount = Number(cfOrder.order_amount || 0);
  const amountMatches = Math.abs(orderAmount - Number(expectedAmount || 0)) <= 0.01 && (cfOrder.order_currency || 'INR').toUpperCase() === 'INR';

  let status: PaymentStatus = 'PENDING';
  let failureReason: string | null = null;

  if (successRefund && totalRefunded >= expectedAmount - 0.01) {
    status = 'REFUNDED';
  } else if (orderStatus === 'PAID' && successPayment) {
    if (amountMatches && Math.abs(Number(successPayment.payment_amount || orderAmount) - expectedAmount) <= 0.01) {
      status = 'SUCCESS';
    } else {
      status = 'FAILED';
      failureReason = 'Verified payment amount did not match order amount.';
    }
  } else if (pendingPayment) {
    status = 'PENDING';
  } else if (orderStatus === 'EXPIRED' || orderStatus === 'TERMINATED') {
    status = 'CANCELLED';
    failureReason = failedPayment?.error_details?.error_description || 'Payment session expired or was cancelled.';
  } else if (failedPayment) {
    status = 'FAILED';
    failureReason = failedPayment.error_details?.error_description || failedPayment.payment_message || 'Payment declined by bank or provider.';
  } else if (droppedPayment) {
    status = 'CANCELLED';
    failureReason = 'Checkout was closed before completing payment.';
  } else if (orderStatus === 'ACTIVE' && cfPayments.length === 0) {
    status = 'CREATED';
  } else {
    status = 'PENDING';
  }

  return {
    status,
    cfPaymentId: chosen?.cf_payment_id !== undefined && chosen?.cf_payment_id !== null ? String(chosen.cf_payment_id) : null,
    bankReference: chosen?.bank_reference || null,
    paymentMethod: formatPaymentMethod(chosen),
    paymentGroup: chosen?.payment_group || null,
    paymentMessage: chosen?.payment_message || null,
    failureReason,
    paymentTimestamp: chosen?.payment_time || null,
    refundId: latestRefund?.refund_id || null,
    refundAmount: totalRefunded > 0 ? totalRefunded : latestRefund?.refund_amount ?? null,
    refundStatus: latestRefund?.refund_status || null,
    refundArn: latestRefund?.refund_arn || null,
    refundedAt: latestRefund?.processed_at || latestRefund?.created_at || null,
    refundDetails: latestRefund
      ? {
          refund_id: latestRefund.refund_id || null,
          cf_refund_id: latestRefund.cf_refund_id || null,
          refund_status: latestRefund.refund_status || null,
          refund_amount: latestRefund.refund_amount ?? null,
          total_refunded: totalRefunded,
          refund_arn: latestRefund.refund_arn || null,
          status_description: latestRefund.status_description || null,
          refund_note: latestRefund.refund_note || null,
          processed_at: latestRefund.processed_at || null,
        }
      : null,
    amountMismatch: Boolean(successPayment && !amountMatches),
  };
}

export async function writePaymentAudit(
  db: SupabaseClient,
  entry: {
    paymentId?: string | null;
    orderId: string;
    event: string;
    oldStatus?: string | null;
    newStatus?: string | null;
    actor: string;
    details?: Record<string, unknown>;
  }
) {
  await db.from('payment_audit_logs').insert({
    payment_id: entry.paymentId || null,
    order_id: entry.orderId,
    event: entry.event,
    old_status: entry.oldStatus || null,
    new_status: entry.newStatus || null,
    actor: entry.actor,
    details: entry.details || {},
  });
}

export async function syncOrderWithCashfree(
  db: SupabaseClient,
  orderId: string,
  options: { actor: string; fromWebhook?: boolean; webhookEventType?: string }
): Promise<{ ok: true; record: PaymentRecord; changed: boolean } | { ok: false; status: number; error: string }> {
  const { data: existing, error: fetchErr } = await db
    .from('payment_transactions')
    .select('*')
    .eq('order_id', orderId)
    .maybeSingle();

  if (fetchErr) return { ok: false, status: 500, error: fetchErr.message };
  if (!existing) return { ok: false, status: 404, error: 'Payment order not found.' };

  const current = existing as PaymentRecord;
  const [orderRes, paymentsRes, refundsRes] = await Promise.all([
    cashfreeGetOrder(orderId),
    cashfreeGetOrderPayments(orderId),
    cashfreeGetOrderRefunds(orderId),
  ]);

  if (!orderRes.ok) return { ok: false, status: orderRes.status, error: orderRes.error };

  const cfPayments = paymentsRes.ok && Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
  const cfRefunds = refundsRes.ok && Array.isArray(refundsRes.data) ? refundsRes.data : [];
  const derived = deriveAuthoritativeState(orderRes.data, cfPayments, cfRefunds, Number(current.amount || 0));

  const nowIso = new Date().toISOString();
  const shouldAdvanceStatus = canTransitionPaymentStatus(current.status, derived.status);
  const nextStatus: PaymentStatus = shouldAdvanceStatus ? derived.status : current.status;

  const updates: Record<string, unknown> = {
    cf_order_id: orderRes.data.cf_order_id ? String(orderRes.data.cf_order_id) : current.cf_order_id || null,
    server_verified: true,
    server_verified_at: nowIso,
    updated_at: nowIso,
  };

  if (options.fromWebhook) {
    updates.webhook_verified = true;
    updates.webhook_verified_at = nowIso;
  }

  if (shouldAdvanceStatus) updates.status = nextStatus;
  if (derived.cfPaymentId) updates.cf_payment_id = derived.cfPaymentId;
  if (derived.bankReference) updates.bank_reference = derived.bankReference;
  if (derived.paymentMethod) updates.payment_method = derived.paymentMethod;
  if (derived.paymentGroup) updates.payment_group = derived.paymentGroup;
  if (derived.paymentMessage) updates.payment_message = derived.paymentMessage;
  if (derived.failureReason && nextStatus !== 'SUCCESS' && nextStatus !== 'REFUNDED') {
    updates.failure_reason = derived.failureReason;
  } else if (nextStatus === 'SUCCESS') {
    updates.failure_reason = null;
  }
  if (derived.paymentTimestamp) updates.payment_timestamp = derived.paymentTimestamp;
  if (derived.refundId) updates.refund_id = derived.refundId;
  if (derived.refundAmount !== null) updates.refund_amount = derived.refundAmount;
  if (derived.refundStatus) updates.refund_status = derived.refundStatus;
  if (derived.refundArn) updates.refund_arn = derived.refundArn;
  if (derived.refundedAt) updates.refunded_at = derived.refundedAt;
  if (derived.refundDetails) updates.refund_details = derived.refundDetails;

  if (nextStatus === 'SUCCESS' && !current.receipt_number) {
    updates.receipt_number = generateReceiptNumber();
    updates.receipt_issued_at = nowIso;
  }

  const { data: updated, error: updateErr } = await db
    .from('payment_transactions')
    .update(updates)
    .eq('id', current.id)
    .select('*')
    .single();

  if (updateErr) return { ok: false, status: 500, error: updateErr.message };

  const finalRecord = updated as PaymentRecord;

  if (shouldAdvanceStatus || options.fromWebhook) {
    await writePaymentAudit(db, {
      paymentId: current.id,
      orderId,
      event: options.fromWebhook ? `webhook:${options.webhookEventType || 'event'}` : 'server_verify',
      oldStatus: current.status,
      newStatus: nextStatus,
      actor: options.actor,
      details: {
        cf_order_status: orderRes.data.order_status,
        cf_payment_id: derived.cfPaymentId,
        payment_method: derived.paymentMethod,
        refund_status: derived.refundStatus,
        amount_mismatch: derived.amountMismatch,
      },
    });
  }

  // Activate agency subscription ONLY after authoritative server verification confirms SUCCESS
  if (
    shouldAdvanceStatus &&
    nextStatus === 'SUCCESS' &&
    current.payment_purpose === 'subscription' &&
    current.agency_id &&
    current.plan_slug
  ) {
    await db
      .from('agencies')
      .update({
        plan_slug: current.plan_slug,
        subscription_status: 'active',
        is_active: true,
        updated_at: nowIso,
      })
      .eq('id', current.agency_id);

    await writePaymentAudit(db, {
      paymentId: current.id,
      orderId,
      event: 'subscription_activated',
      oldStatus: current.status,
      newStatus: 'SUCCESS',
      actor: options.actor,
      details: { agency_id: current.agency_id, plan_slug: current.plan_slug },
    });
  }

  // Increment coupon usage atomically-once upon verified SUCCESS (best-effort)
  if (shouldAdvanceStatus && nextStatus === 'SUCCESS' && current.coupon_code) {
    const { data: cpn } = await db
      .from('coupons')
      .select('id, used_count')
      .eq('code', current.coupon_code)
      .maybeSingle();
    if (cpn?.id) {
      await db
        .from('coupons')
        .update({ used_count: Number(cpn.used_count || 0) + 1 })
        .eq('id', cpn.id);
    }
  }

  return { ok: true, record: finalRecord, changed: shouldAdvanceStatus };
}
