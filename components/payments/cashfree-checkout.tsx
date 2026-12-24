'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/lib/auth-context';
import {
  PAYMENT_PURPOSE_LABELS,
  formatINR,
  type PaymentPurpose,
} from '@/lib/payment-types';
import type { SubscriptionPlan } from '@/lib/saas-types';

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_self' | '_blank' | '_top' | '_modal';
      }) => Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown }>;
    };
  }
}

function loadCashfreeSdk(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required'));
  if (typeof window.Cashfree === 'function') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('cashfree-sdk-v3');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree SDK')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'cashfree-sdk-v3';
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Cashfree checkout script. Check your internet connection.'));
    document.head.appendChild(script);
  });
}

type CashfreeCheckoutProps = {
  initialPurpose?: PaymentPurpose;
  initialPlanSlug?: string;
  initialBillingCycle?: 'monthly' | 'annual';
  initialAmount?: number | '';
  onOrderCreated?: (orderId: string) => void;
};

type GatewayStatus = {
  configured: boolean;
  cashfree_configured: boolean;
  database_write_configured: boolean;
  environment: 'sandbox' | 'production';
};

export function CashfreeCheckout({
  initialPurpose = 'processing_fee',
  initialPlanSlug = '',
  initialBillingCycle = 'monthly',
  initialAmount = '',
}: CashfreeCheckoutProps) {
  const { user, apiFetch } = useAuth();
  const [gateway, setGateway] = useState<GatewayStatus | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [purpose, setPurpose] = useState<PaymentPurpose>(initialPurpose);
  const [planSlug, setPlanSlug] = useState(initialPlanSlug);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(initialBillingCycle);
  const [couponCode, setCouponCode] = useState('');
  const [customAmount, setCustomAmount] = useState<string>(initialAmount !== '' ? String(initialAmount) : '');
  const [applyTax, setApplyTax] = useState(false);

  const [orderId, setOrderId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/payments/config?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch('/api/public/plans', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
    ])
      .then(([cfg, plansData]) => {
        if (!active) return;
        if (cfg) setGateway(cfg as GatewayStatus);
        if (Array.isArray(plansData?.plans)) {
          setPlans(plansData.plans as SubscriptionPlan[]);
          if (!planSlug && plansData.plans.length > 0) {
            const priced = (plansData.plans as SubscriptionPlan[]).find(
              (p) => p.monthly_price !== null || p.annual_price !== null
            );
            if (priced) setPlanSlug(priced.slug);
          }
        }
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.slug === planSlug) || null,
    [plans, planSlug]
  );

  // Display preview only; backend authoritatively recomputes and validates all amounts
  const summary = useMemo(() => {
    if (purpose === 'subscription') {
      const price =
        selectedPlan && (billingCycle === 'annual' ? selectedPlan.annual_price : selectedPlan.monthly_price);
      if (price === null || price === undefined || Number(price) <= 0) {
        return { base: null as number | null, taxPct: selectedPlan?.gst_pct ?? 18, tax: 0, total: null as number | null };
      }
      const base = Number(price);
      const taxPct = Number(selectedPlan?.gst_pct ?? 18);
      const tax = Math.round(base * (taxPct / 100) * 100) / 100;
      return { base, taxPct, tax, total: Math.round((base + tax) * 100) / 100 };
    }
    const amt = Number(customAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return { base: null, taxPct: applyTax ? 18 : 0, tax: 0, total: null };
    }
    const taxPct = applyTax ? 18 : 0;
    const tax = applyTax ? Math.round(amt * 0.18 * 100) / 100 : 0;
    return { base: amt, taxPct, tax, total: Math.round((amt + tax) * 100) / 100 };
  }, [purpose, selectedPlan, billingCycle, customAmount, applyTax]);

  async function handlePayNow(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (gateway !== null && !gateway.configured) {
      setError('Online payments are currently unavailable because the payment gateway is not configured on the production server.');
      return;
    }

    const cleanMobile = customerMobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    if (purpose !== 'subscription') {
      const amt = Number(customAmount);
      if (!Number.isFinite(amt) || amt < 1 || amt > 1000000) {
        setError('Enter a payment amount between ₹1 and ₹10,00,000.');
        return;
      }
    } else if (!selectedPlan || summary.base === null) {
      setError('Please choose a subscription plan with a published price.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_mobile: cleanMobile,
          payment_purpose: purpose,
          plan_slug: purpose === 'subscription' ? planSlug : undefined,
          billing_cycle: purpose === 'subscription' ? billingCycle : undefined,
          coupon_code: purpose === 'subscription' && couponCode.trim() ? couponCode.trim().toUpperCase() : undefined,
          amount: purpose !== 'subscription' ? Number(customAmount) : undefined,
          apply_tax: purpose !== 'subscription' ? applyTax : undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.payment_session_id) {
        setError(data?.error || 'Could not initiate payment order. Please try again.');
        setSubmitting(false);
        return;
      }

      setOrderId(String(data.order_id));

      await loadCashfreeSdk();
      if (typeof window.Cashfree !== 'function') {
        throw new Error('Cashfree checkout SDK failed to initialize.');
      }

      const cashfree = window.Cashfree({
        mode: data.cashfree_mode === 'production' ? 'production' : 'sandbox',
      });

      const result = await cashfree.checkout({
        paymentSessionId: data.payment_session_id,
        redirectTarget: '_self',
      });

      if (result?.error) {
        setError(result.error.message || 'Unable to launch Cashfree Checkout.');
        setSubmitting(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error starting payment checkout.');
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="border-border lg:col-span-3">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Secure Online Payment</CardTitle>
              <CardDescription className="text-xs">
                Powered by Cashfree Payments · Verified server-side before confirmation.
              </CardDescription>
            </div>
            {!loadingConfig && gateway ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-[11px] font-medium uppercase text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
                {gateway.environment === 'production' ? 'Live' : 'Sandbox'}
              </span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {!loadingConfig && gateway && !gateway.configured ? (
            <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Online payments are temporarily unavailable</p>
                  <p className="mt-1 text-[11px] leading-relaxed">
                    {!gateway.cashfree_configured
                      ? 'The production server cannot access CASHFREE_APP_ID and CASHFREE_SECRET_KEY yet. '
                      : ''}
                    {!gateway.database_write_configured
                      ? 'The production server is missing a valid SUPABASE_SERVICE_ROLE_KEY for order recording. '
                      : ''}
                    Set these in your production host environment variables (or re-publish after updating Secrets), then redeploy/restart the server.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <form onSubmit={handlePayNow} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="cf-name" className="text-xs">Customer Full Name</Label>
                <Input
                  id="cf-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter full name"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="cf-email" className="text-xs">Email Address</Label>
                <Input
                  id="cf-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="cf-mobile" className="text-xs">Mobile Number (10 digits)</Label>
                <Input
                  id="cf-mobile"
                  type="tel"
                  required
                  maxLength={13}
                  value={customerMobile}
                  onChange={(e) => setCustomerMobile(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs">Payment Purpose</Label>
              <Select value={purpose} onValueChange={(v) => setPurpose(v as PaymentPurpose)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_PURPOSE_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {purpose === 'subscription' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Subscription Plan</Label>
                  <Select value={planSlug} onValueChange={setPlanSlug}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Choose plan" />
                    </SelectTrigger>
                    <SelectContent>
                      {plans.map((p) => {
                        const rate = billingCycle === 'annual' ? p.annual_price : p.monthly_price;
                        return (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name} {rate ? `(${formatINR(rate)})` : '(Contact Sales)'}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Billing Cycle</Label>
                  <Select value={billingCycle} onValueChange={(v) => setBillingCycle(v as 'monthly' | 'annual')}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="annual">Annual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="cf-coupon" className="text-xs">Coupon Code (Optional)</Label>
                  <Input
                    id="cf-coupon"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="mt-1 font-mono uppercase"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Final discount and payable total are validated server-side before order creation.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="cf-amount" className="text-xs">Payment Amount (INR)</Label>
                  <Input
                    id="cf-amount"
                    type="number"
                    min={1}
                    max={1000000}
                    step="0.01"
                    required
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="Enter amount in INR"
                    className="mt-1 font-mono tabular-nums"
                  />
                </div>
                <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2.5 text-xs">
                  <span>Include applicable tax (18%)</span>
                  <Switch checked={applyTax} onCheckedChange={setApplyTax} />
                </label>
              </div>
            )}

            {error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                {error}
              </div>
            ) : null}

            <Button
              type="submit"
              disabled={submitting || loadingConfig || (gateway !== null && !gateway.configured)}
              className="h-11 w-full bg-[#0B3D2E] text-sm font-semibold text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Redirecting to Cashfree Checkout...
                </>
              ) : (
                <>
                  <Lock className="mr-2 h-4 w-4" />
                  Pay Now {summary.total !== null ? `· ${formatINR(summary.total)}` : ''}
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-2">
        <Card className="border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Order Summary</CardTitle>
            <CardDescription className="text-xs">
              Amounts are recalculated on the server before checkout.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Customer</span>
              <span className="truncate font-medium text-foreground">{customerName || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Mobile</span>
              <span className="font-mono text-foreground">{customerMobile || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Email</span>
              <span className="truncate text-foreground">{customerEmail || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Purpose</span>
              <span className="text-right font-medium text-foreground">{PAYMENT_PURPOSE_LABELS[purpose]}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Order ID</span>
              <span className="font-mono text-foreground">{orderId || 'Generated on Pay Now'}</span>
            </div>
            <div className="border-t border-border pt-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Amount</span>
                <span className="font-mono tabular-nums text-foreground">
                  {summary.base !== null ? formatINR(summary.base) : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Applicable Taxes ({summary.taxPct}%)</span>
                <span className="font-mono tabular-nums text-foreground">{formatINR(summary.tax)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2.5 text-sm font-bold">
                <span className="text-foreground">Total Payable</span>
                <span className="font-mono tabular-nums text-[#0B3D2E] dark:text-[#E5F7F0] dark:text-[#2DBF91]">
                  {summary.total !== null ? formatINR(summary.total) : '—'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2.5">
            <CardTitle className="text-sm">Supported Payment Methods</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-2">
              <Smartphone className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
              <span>UPI / QR</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-2">
              <CreditCard className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
              <span>Debit &amp; Credit Cards</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-2">
              <Building2 className="h-3.5 w-3.5 text-[#0B3D2E] dark:text-[#E5F7F0] dark:text-slate-300" />
              <span>Net Banking</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-2">
              <Wallet className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
              <span>Supported Wallets</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
