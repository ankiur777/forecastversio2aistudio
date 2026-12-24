import { NextResponse } from 'next/server';
import {
  cashfreeCreateOrder,
  createOrderAccessToken,
  createServiceSupabase,
  generateOrderId,
  getAppOrigin,
  getCashfreeConfig,
  getServiceRoleKeyStatus,
  writePaymentAudit,
} from '@/lib/cashfree';
import { PAYMENT_PURPOSE_LABELS, type PaymentPurpose } from '@/lib/payment-types';
import { createUserSupabase, getSessionFromRequest, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PURPOSES = new Set<PaymentPurpose>([
  'subscription',
  'processing_fee',
  'consultation_fee',
  'service_fee',
  'custom_payment',
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      {
        error:
          'Cashfree Payment Gateway credentials are not available on this server. Set CASHFREE_APP_ID, CASHFREE_SECRET_KEY, and CASHFREE_ENVIRONMENT in your production host environment variables (or AI Studio Settings > Secrets and re-publish), then redeploy/restart.',
        setup_required: true,
      },
      { status: 503 }
    );
  }

  const serviceKeyStatus = getServiceRoleKeyStatus();
  if (serviceKeyStatus === 'anon_or_publishable') {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SERVICE_ROLE_KEY is currently set to your Supabase anon/publishable key. Replace it in Settings > Secrets with your Supabase service_role (secret) key from Supabase Dashboard > Project Settings > API, then restart the server.',
        setup_required: true,
      },
      { status: 503 }
    );
  }

  const adminDb = createServiceSupabase();
  if (!adminDb) {
    return NextResponse.json(
      {
        error:
          'Server database write key (SUPABASE_SERVICE_ROLE_KEY) is not configured yet. Add SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets to enable secure payment order recording.',
        setup_required: true,
      },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const session = getSessionFromRequest(req);
  const customerName = typeof body.customer_name === 'string' ? body.customer_name.trim() : session?.name || '';
  const customerEmail = typeof body.customer_email === 'string' ? body.customer_email.trim().toLowerCase() : session?.email || '';
  const rawMobile = typeof body.customer_mobile === 'string' ? body.customer_mobile.replace(/\D/g, '') : '';
  const customerMobile = rawMobile.length > 10 ? rawMobile.slice(-10) : rawMobile;
  const purpose = (typeof body.payment_purpose === 'string' ? body.payment_purpose.trim() : 'service_fee') as PaymentPurpose;
  const planSlug = typeof body.plan_slug === 'string' ? body.plan_slug.trim().toLowerCase() : '';
  const billingCycle = body.billing_cycle === 'annual' ? 'annual' : 'monthly';
  const couponCode = typeof body.coupon_code === 'string' ? body.coupon_code.trim().toUpperCase() : '';
  const applyTax = body.apply_tax === true;

  if (!ALLOWED_PURPOSES.has(purpose)) {
    return NextResponse.json({ error: 'Invalid payment purpose selected.' }, { status: 400 });
  }
  if (!customerName || customerName.length < 2) {
    return NextResponse.json({ error: 'Enter a valid customer name.' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return NextResponse.json({ error: 'Enter a valid customer email address.' }, { status: 400 });
  }
  if (!/^[6-9]\d{9}$/.test(customerMobile)) {
    return NextResponse.json({ error: 'Enter a valid 10-digit Indian mobile number.' }, { status: 400 });
  }

  // Server-side amount calculation & validation (never trust client-computed totals)
  let baseAmount = 0;
  let taxPct = 0;
  let taxAmount = 0;
  let totalAmount = 0;
  let appliedCoupon: string | null = null;
  let agencyId: string | null = null;

  if (session?.team_member_id) {
    const userSb = createUserSupabase(session.sb_at);
    const lookupDb = userSb || adminDb;
    const { data: member } = await lookupDb
      .from('team_members')
      .select('agency_id')
      .eq('id', session.team_member_id)
      .maybeSingle();
    if (member?.agency_id) agencyId = String(member.agency_id);
  }

  if (purpose === 'subscription') {
    if (!planSlug) {
      return NextResponse.json({ error: 'Select a subscription plan.' }, { status: 400 });
    }
    const { data: plan, error: planErr } = await adminDb
      .from('subscription_plans')
      .select('slug, name, monthly_price, annual_price, gst_pct, is_active')
      .eq('slug', planSlug)
      .eq('is_active', true)
      .maybeSingle();

    if (planErr || !plan) {
      return NextResponse.json({ error: 'Selected subscription plan is not available.' }, { status: 400 });
    }
    const rawPrice = billingCycle === 'annual' ? plan.annual_price : plan.monthly_price;
    if (rawPrice === null || rawPrice === undefined || Number(rawPrice) <= 0) {
      return NextResponse.json(
        { error: 'This plan does not have a published online price yet. Please contact sales.' },
        { status: 400 }
      );
    }

    baseAmount = round2(Number(rawPrice));
    taxPct = Number(plan.gst_pct ?? 18);

    if (couponCode) {
      const { data: cpn } = await adminDb
        .from('coupons')
        .select('code, discount_type, discount_value, max_uses, used_count, is_active')
        .eq('code', couponCode)
        .eq('is_active', true)
        .maybeSingle();

      if (!cpn) {
        return NextResponse.json({ error: 'Coupon code is invalid or inactive.' }, { status: 400 });
      }
      if (cpn.max_uses !== null && Number(cpn.used_count || 0) >= Number(cpn.max_uses)) {
        return NextResponse.json({ error: 'This coupon has reached its usage limit.' }, { status: 400 });
      }
      const discount =
        cpn.discount_type === 'percent'
          ? round2(baseAmount * (Math.min(100, Number(cpn.discount_value || 0)) / 100))
          : round2(Number(cpn.discount_value || 0));
      baseAmount = Math.max(1, round2(baseAmount - discount));
      appliedCoupon = String(cpn.code);
    }

    taxAmount = round2(baseAmount * (taxPct / 100));
    totalAmount = round2(baseAmount + taxAmount);
  } else {
    const rawAmt = Number(body.amount);
    if (!Number.isFinite(rawAmt) || rawAmt < 1 || rawAmt > 1000000) {
      return NextResponse.json(
        { error: 'Payment amount must be between INR 1 and INR 10,00,000.' },
        { status: 400 }
      );
    }
    baseAmount = round2(rawAmt);
    taxPct = applyTax ? 18 : 0;
    taxAmount = applyTax ? round2(baseAmount * 0.18) : 0;
    totalAmount = round2(baseAmount + taxAmount);
  }

  const orderId = generateOrderId();
  const orderAccessToken = createOrderAccessToken(orderId);
  const origin = getAppOrigin(req);
  const returnUrl = `${origin}/payments/status?order_id={order_id}&sig=${encodeURIComponent(orderAccessToken)}`;
  const notifyUrl = `${origin}/api/payments/webhook`;
  const customerId = session?.uid || `cust_${customerMobile}`;

  const cfRes = await cashfreeCreateOrder({
    orderId,
    amount: totalAmount,
    currency: 'INR',
    customerId,
    customerName,
    customerEmail,
    customerPhone: customerMobile,
    returnUrl,
    notifyUrl,
    orderNote: `${PAYMENT_PURPOSE_LABELS[purpose]}${planSlug ? ` (${planSlug})` : ''}`,
    orderTags: {
      purpose,
      ...(planSlug ? { plan_slug: planSlug } : {}),
    },
  });

  if (!cfRes.ok || !cfRes.data?.payment_session_id) {
    return NextResponse.json(
      { error: cfRes.ok ? 'Cashfree did not return a payment session.' : cfRes.error },
      { status: 502 }
    );
  }

  const { data: inserted, error: insertErr } = await adminDb
    .from('payment_transactions')
    .insert({
      order_id: orderId,
      cf_order_id: cfRes.data.cf_order_id ? String(cfRes.data.cf_order_id) : null,
      provider_ref: cfRes.data.cf_order_id ? String(cfRes.data.cf_order_id) : orderId,
      agency_id: agencyId,
      plan_slug: purpose === 'subscription' ? planSlug : null,
      billing_cycle: purpose === 'subscription' ? billingCycle : null,
      coupon_code: appliedCoupon,
      user_id: session?.auth_uid || null,
      team_member_id: session?.team_member_id || null,
      customer_id: customerId,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_mobile: customerMobile,
      payment_purpose: purpose,
      base_amount: baseAmount,
      tax_amount: taxAmount,
      tax_pct: taxPct,
      amount: totalAmount,
      currency: 'INR',
      status: 'CREATED',
      environment: cfg.environment,
    })
    .select('id, order_id, amount, base_amount, tax_amount, tax_pct, currency, status, created_at')
    .single();

  if (insertErr) {
    console.error('[payments/create-order] payment_transactions insert failed:', insertErr);
    const code = insertErr.code || '';
    const detail = insertErr.message || 'Unknown database error';
    const hint =
      code === '42501' || /permission denied/i.test(detail)
        ? 'Verify that SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets is your Supabase service_role (secret) key, not the anon/publishable key.'
        : code === 'PGRST204' || code === '42703' || /schema cache/i.test(detail)
          ? 'Run NOTIFY pgrst, \'reload schema\'; in Supabase SQL Editor and re-run 20261223000000_cashfree_payments.sql.'
          : 'Check Supabase logs or re-run 20261223000000_cashfree_payments.sql.';
    return NextResponse.json(
      {
        error: `Could not save payment order (${code || 'DB_ERR'}: ${detail}). ${hint}`,
        code,
      },
      { status: 500 }
    );
  }

  await writePaymentAudit(adminDb, {
    paymentId: inserted.id,
    orderId,
    event: 'order_created',
    oldStatus: null,
    newStatus: 'CREATED',
    actor: session?.login_id || customerEmail,
    details: {
      purpose,
      plan_slug: planSlug || null,
      base_amount: baseAmount,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      environment: cfg.environment,
    },
  });

  return NextResponse.json({
    order_id: orderId,
    payment_session_id: cfRes.data.payment_session_id,
    cashfree_mode: cfg.environment,
    order_access_token: orderAccessToken,
    amount: totalAmount,
    base_amount: baseAmount,
    tax_amount: taxAmount,
    tax_pct: taxPct,
    currency: 'INR',
    coupon_code: appliedCoupon,
    payment_purpose: purpose,
    status: 'CREATED',
  });
}
