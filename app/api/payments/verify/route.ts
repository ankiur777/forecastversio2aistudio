import { NextResponse } from 'next/server';
import {
  createServiceSupabase,
  getCashfreeConfig,
  syncOrderWithCashfree,
  verifyOrderAccessToken,
} from '@/lib/cashfree';
import { getSessionFromRequest, isAdmin, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handleVerify(req: Request, orderId: string, sig: string | null) {
  const cleanOrderId = orderId.trim();
  if (!cleanOrderId || !/^[a-zA-Z0-9_-]{6,64}$/.test(cleanOrderId)) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
  }

  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      { error: 'Cashfree credentials are not configured on the server.', setup_required: true },
      { status: 503 }
    );
  }

  const adminDb = createServiceSupabase();
  if (!adminDb) {
    return NextResponse.json(
      { error: 'Server database write key (SUPABASE_SERVICE_ROLE_KEY) is not configured.', setup_required: true },
      { status: 503 }
    );
  }

  // Authorize caller: valid HMAC order access token OR signed-in owner / Main Admin
  const session = getSessionFromRequest(req);
  const sigValid = verifyOrderAccessToken(cleanOrderId, sig);

  if (!sigValid && !session) {
    return NextResponse.json({ error: 'Unauthorized to verify this payment order.' }, { status: 401 });
  }

  if (!sigValid && session && !isAdmin(session)) {
    const { data: orderRow } = await adminDb
      .from('payment_transactions')
      .select('user_id, team_member_id, customer_email')
      .eq('order_id', cleanOrderId)
      .maybeSingle();

    if (!orderRow) {
      return NextResponse.json({ error: 'Payment order not found.' }, { status: 404 });
    }
    const ownsOrder =
      (orderRow.user_id && orderRow.user_id === session.auth_uid) ||
      (orderRow.team_member_id && session.team_member_id && orderRow.team_member_id === session.team_member_id) ||
      (orderRow.customer_email && orderRow.customer_email.toLowerCase() === session.email.toLowerCase());

    if (!ownsOrder) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
  }

  const result = await syncOrderWithCashfree(adminDb, cleanOrderId, {
    actor: session?.login_id || 'customer_verify',
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const r = result.record;
  return NextResponse.json({
    verified: Boolean(r.server_verified),
    changed: result.changed,
    payment: {
      id: r.id,
      order_id: r.order_id,
      cf_order_id: r.cf_order_id,
      cf_payment_id: r.cf_payment_id,
      receipt_number: r.receipt_number,
      customer_name: r.customer_name,
      customer_email: r.customer_email,
      customer_mobile: r.customer_mobile,
      payment_purpose: r.payment_purpose,
      plan_slug: r.plan_slug,
      billing_cycle: r.billing_cycle,
      coupon_code: r.coupon_code,
      base_amount: r.base_amount,
      tax_amount: r.tax_amount,
      tax_pct: r.tax_pct,
      amount: r.amount,
      currency: r.currency,
      status: r.status,
      payment_method: r.payment_method,
      bank_reference: r.bank_reference,
      payment_message: r.payment_message,
      failure_reason: r.failure_reason,
      environment: r.environment,
      payment_timestamp: r.payment_timestamp,
      server_verified: r.server_verified,
      server_verified_at: r.server_verified_at,
      webhook_verified: r.webhook_verified,
      refund_id: r.refund_id,
      refund_amount: r.refund_amount,
      refund_status: r.refund_status,
      refund_arn: r.refund_arn,
      refunded_at: r.refunded_at,
      created_at: r.created_at,
    },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  return handleVerify(req, url.searchParams.get('order_id') || '', url.searchParams.get('sig'));
}

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  return handleVerify(
    req,
    typeof body?.order_id === 'string' ? body.order_id : '',
    typeof body?.sig === 'string' ? body.sig : null
  );
}
