import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/cashfree';
import { createUserSupabase, isMissingRpcError, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const userSb = createUserSupabase(auth.session.sb_at);
  const serviceSb = createServiceSupabase();
  const db = userSb || serviceSb;
  if (!db) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  // User-scoped Supabase JWT enforces RLS customer_select_own_transactions automatically;
  // when falling back to service client, apply explicit ownership filter strictly.
  let query = db
    .from('payment_transactions')
    .select(
      'id, order_id, cf_order_id, cf_payment_id, receipt_number, plan_slug, billing_cycle, coupon_code, customer_name, customer_email, customer_mobile, payment_purpose, base_amount, tax_amount, tax_pct, amount, currency, status, payment_method, bank_reference, failure_reason, environment, payment_timestamp, server_verified, webhook_verified, refund_id, refund_amount, refund_status, refund_arn, refunded_at, receipt_issued_at, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(200);

  if (auth.session.role === 'Super Admin' || !userSb) {
    const email = auth.session.email.trim().toLowerCase();
    const filters = [`user_id.eq.${auth.session.auth_uid}`];
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
      filters.push(`customer_email.eq.${email}`);
    }
    if (auth.session.team_member_id) {
      filters.push(`team_member_id.eq.${auth.session.team_member_id}`);
    }
    query = query.or(filters.join(','));
  }

  const { data, error } = await query;
  if (error) {
    const migrationMissing =
      isMissingRpcError(error) || /does not exist|schema cache|column .* does not exist/i.test(error.message || '');
    return NextResponse.json(
      {
        payments: [],
        migration_required: migrationMissing,
        error: migrationMissing
          ? 'Run supabase/migrations/20261223000000_cashfree_payments.sql in Supabase SQL Editor to enable payment history.'
          : error.message,
      },
      { status: migrationMissing ? 200 : 500 }
    );
  }

  return NextResponse.json({ payments: data || [], migration_required: false });
}
