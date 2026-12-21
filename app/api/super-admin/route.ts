import { NextResponse } from 'next/server';
import { createUserSupabase, isMissingRpcError, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [agenciesRes, plansRes, enquiriesRes, couponsRes, annRes, payRes, auditRes] = await Promise.all([
    sb.from('agencies').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('subscription_plans').select('*').order('sort_order', { ascending: true }),
    sb.from('public_enquiries').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('coupons').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('platform_announcements').select('*').order('created_at', { ascending: false }).limit(50),
    sb.from('payment_transactions').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  const migrationMissing = isMissingRpcError(agenciesRes.error) || isMissingRpcError(plansRes.error) || /does not exist|schema cache/i.test(agenciesRes.error?.message || '') || /does not exist|schema cache/i.test(plansRes.error?.message || '');
  const agencies = (!agenciesRes.error ? agenciesRes.data || [] : []) as Array<{ id: string; subscription_status: string; plan_slug: string; created_at: string }>;
  const plans = (!plansRes.error ? plansRes.data || [] : []) as Array<{ slug: string; monthly_price: number | null }>;
  const priceBySlug = new Map(plans.map((p) => [p.slug, Number(p.monthly_price || 0)]));
  const activeAgencies = agencies.filter((a) => a.subscription_status === 'active');
  const mrr = activeAgencies.reduce((s, a) => s + (priceBySlug.get(a.plan_slug) || 0), 0);

  return NextResponse.json({
    migration_required: migrationMissing,
    summary: {
      total_agencies: agencies.length,
      active_subscriptions: activeAgencies.length,
      trial_accounts: agencies.filter((a) => a.subscription_status === 'trial').length,
      expired_subscriptions: agencies.filter((a) => a.subscription_status === 'expired' || a.subscription_status === 'cancelled').length,
      mrr, arr: mrr * 12,
      open_enquiries: (!enquiriesRes.error ? enquiriesRes.data || [] : []).filter((e: { status: string }) => e.status === 'New' || e.status === 'In Progress').length,
    },
    agencies: !agenciesRes.error ? agenciesRes.data || [] : [],
    plans: !plansRes.error ? plansRes.data || [] : [],
    enquiries: !enquiriesRes.error ? enquiriesRes.data || [] : [],
    coupons: !couponsRes.error ? couponsRes.data || [] : [],
    announcements: !annRes.error ? annRes.data || [] : [],
    transactions: !payRes.error ? payRes.data || [] : [],
    audit_logs: !auditRes.error ? auditRes.data || [] : [],
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(body?.action || '');
  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (action === 'create_coupon') {
    const code = String(body?.code || '').trim().toUpperCase();
    const discountType = body?.discount_type === 'fixed' ? 'fixed' : 'percent';
    const discountValue = Math.max(0, Number(body?.discount_value) || 0);
    if (!code) return NextResponse.json({ error: 'Coupon code is required.' }, { status: 400 });
    const { error } = await sb.from('coupons').insert({ code, discount_type: discountType, discount_value: discountValue, max_uses: body?.max_uses ? Number(body.max_uses) : null, is_active: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (action === 'create_announcement') {
    const title = String(body?.title || '').trim();
    const annBody = String(body?.body || '').trim();
    const audience = ['all', 'admins', 'trials'].includes(String(body?.audience)) ? String(body?.audience) : 'all';
    if (!title || !annBody) return NextResponse.json({ error: 'Title and message are required.' }, { status: 400 });
    const { error } = await sb.from('platform_announcements').insert({ title, body: annBody, audience, created_by: auth.session.login_id, is_active: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const entity = String(body?.entity || '');
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });
  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (entity === 'plan') {
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body?.monthly_price !== undefined) updates.monthly_price = body.monthly_price === '' || body.monthly_price === null ? null : Math.max(0, Number(body.monthly_price));
    if (body?.annual_price !== undefined) updates.annual_price = body.annual_price === '' || body.annual_price === null ? null : Math.max(0, Number(body.annual_price));
    if (body?.gst_pct !== undefined) updates.gst_pct = Math.max(0, Math.min(28, Number(body.gst_pct) || 18));
    if (body?.trial_days !== undefined) updates.trial_days = Math.max(0, Math.floor(Number(body.trial_days) || 0));
    if (body?.max_users !== undefined) updates.max_users = body.max_users === '' || body.max_users === null ? null : Math.max(1, Math.floor(Number(body.max_users)));
    if (body?.max_branches !== undefined) updates.max_branches = body.max_branches === '' || body.max_branches === null ? null : Math.max(1, Math.floor(Number(body.max_branches)));
    if (body?.max_leads_monthly !== undefined) updates.max_leads_monthly = body.max_leads_monthly === '' || body.max_leads_monthly === null ? null : Math.max(1, Math.floor(Number(body.max_leads_monthly)));
    if (body?.is_recommended !== undefined) updates.is_recommended = Boolean(body.is_recommended);
    if (body?.is_active !== undefined) updates.is_active = Boolean(body.is_active);
    const { error } = await sb.from('subscription_plans').update(updates).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (entity === 'agency') {
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body?.subscription_status && ['trial', 'active', 'past_due', 'expired', 'cancelled'].includes(String(body.subscription_status))) updates.subscription_status = String(body.subscription_status);
    if (body?.plan_slug) updates.plan_slug = String(body.plan_slug);
    if (body?.is_active !== undefined) updates.is_active = Boolean(body.is_active);
    const { error } = await sb.from('agencies').update(updates).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (entity === 'enquiry') {
    const status = String(body?.status || 'In Progress');
    if (!['New', 'In Progress', 'Resolved', 'Closed'].includes(status)) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
    const { error } = await sb.from('public_enquiries').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unsupported entity.' }, { status: 400 });
}
