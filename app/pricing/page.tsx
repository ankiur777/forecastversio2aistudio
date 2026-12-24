'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Check, Loader2, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEFAULT_PLAN_DEFINITIONS, type SubscriptionPlan } from '@/lib/saas-types';

const COMPARISON_ROWS: Array<{ label: string; starter: boolean | string; pro: boolean | string; business: boolean | string; enterprise: boolean | string }> = [
  { label: 'Lead & Customer CRM', starter: true, pro: true, business: true, enterprise: true },
  { label: 'Loan Application Pipeline', starter: true, pro: true, business: true, enterprise: true },
  { label: 'Eligibility Forecaster & Calculators', starter: true, pro: true, business: true, enterprise: true },
  { label: 'Banks & NBFC Policy Database', starter: 'View', pro: true, business: true, enterprise: true },
  { label: 'Commission Tracking & Reconciliation', starter: false, pro: true, business: true, enterprise: true },
  { label: 'Employee & Team Management', starter: 'Up to 3', pro: 'Up to 15', business: 'Up to 50', enterprise: 'Custom' },
  { label: 'Sub-DSA & Connector Ledger', starter: false, pro: true, business: true, enterprise: true },
  { label: 'Reports & Analytics Suite (13 views)', starter: 'Basic', pro: true, business: true, enterprise: true },
  { label: 'Multi-Branch Management', starter: false, pro: 'Up to 2', business: 'Up to 10', enterprise: 'Custom' },
  { label: 'Excel / CSV / PDF Exports', starter: true, pro: true, business: true, enterprise: true },
  { label: 'Priority Onboarding & Support', starter: false, pro: false, business: true, enterprise: true },
];

function formatPrice(value: number | null, currency: string) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || 'INR', maximumFractionDigits: 0 }).format(Number(value)); }
  catch { return `INR ${Number(value).toLocaleString('en-IN')}`; }
}

export default function PricingPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLAN_DEFINITIONS);
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const [loading, setLoading] = useState(true);
  const [usingDefaults, setUsingDefaults] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/public/plans').then((res) => res.json()).then((data) => {
      if (!active) return;
      if (Array.isArray(data?.plans) && data.plans.length > 0) { setPlans(data.plans); setUsingDefaults(Boolean(data.source === 'defaults')); }
    }).catch(() => { if (active) setUsingDefaults(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const hasAnyConfiguredPrice = plans.some((p) => (billing === 'monthly' ? p.monthly_price : p.annual_price) !== null);
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Plans & Pricing</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">Transparent tiers built to grow with your agency</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground">Start with a free trial workspace. Plan pricing, limits, and billing terms are managed directly by the platform administrator inside the Super Admin console.</p>
          <div className="mt-8 inline-flex items-center rounded-lg border border-border bg-background p-1">
            <button type="button" onClick={() => setBilling('monthly')} className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${billing === 'monthly' ? 'bg-[#0B3D2E] text-white dark:bg-[#2DBF91] dark:text-[#06241B]' : 'text-muted-foreground hover:text-foreground'}`}>Monthly Billing</button>
            <button type="button" onClick={() => setBilling('annual')} className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${billing === 'annual' ? 'bg-[#0B3D2E] text-white dark:bg-[#2DBF91] dark:text-[#06241B]' : 'text-muted-foreground hover:text-foreground'}`}>Annual Billing</button>
          </div>
          {!loading && !hasAnyConfiguredPrice ? (
            <p className="mx-auto mt-5 max-w-xl rounded-md border border-border bg-background px-4 py-2.5 text-xs text-muted-foreground">
              {usingDefaults ? 'Live plan pricing has not been published yet. Contact sales for a custom quote or configure prices inside Super Admin after running the SaaS schema migration.' : 'Plan pricing is currently configured on request. Contact sales for a tailored quotation or set public rates in the Super Admin console.'}
            </p>
          ) : null}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const formatted = formatPrice(billing === 'monthly' ? plan.monthly_price : plan.annual_price, plan.currency);
              return (
                <div key={plan.id} className={`flex flex-col rounded-xl border bg-card p-6 ${plan.is_recommended ? 'border-[#2DBF91] shadow-md ring-1 ring-[#2DBF91]/25' : 'border-border'}`}>
                  <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold text-foreground">{plan.name}</h2>{plan.is_recommended ? <span className="text-[11px] font-semibold uppercase tracking-wide text-[#16875D] dark:text-[#2DBF91]">Recommended</span> : null}</div>
                  <p className="mt-1 text-xs text-muted-foreground">{plan.target_audience}</p>
                  <div className="mt-6 border-b border-border pb-5">
                    {formatted ? (<><div className="flex items-baseline gap-1"><span className="font-mono text-3xl font-bold tabular-nums text-foreground">{formatted}</span><span className="text-xs text-muted-foreground">/{billing === 'monthly' ? 'mo' : 'yr'}</span></div><p className="mt-1 text-[11px] text-muted-foreground">Excl. {plan.gst_pct}% GST · {plan.trial_days}-day trial</p></>) : (<><div className="text-xl font-semibold text-foreground">Contact Sales</div><p className="mt-1 text-[11px] text-muted-foreground">Price configured by Admin · {plan.trial_days}-day trial</p></>)}
                  </div>
                  <ul className="mt-5 flex-1 space-y-2.5 text-xs text-foreground">{plan.features.map((f) => <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" /><span>{f}</span></li>)}</ul>
                  <div className="mt-6 space-y-2">
                    <Button asChild className={`w-full ${plan.is_recommended ? 'bg-[#0B3D2E] text-white hover:bg-[#073629]' : 'bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-secondary dark:text-foreground dark:hover:bg-accent'}`}><Link href={`/register?plan=${encodeURIComponent(plan.slug)}`}>Start Free Trial <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link></Button>
                    {formatted ? (
                      <Button asChild variant="outline" size="sm" className="w-full text-xs"><Link href={`/pay?purpose=subscription&plan=${encodeURIComponent(plan.slug)}&billing=${billing}`}>Pay Now</Link></Button>
                    ) : (
                      <Button asChild variant="outline" size="sm" className="w-full text-xs"><Link href="/contact">Contact Sales</Link></Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-8 text-center text-xs text-muted-foreground">All subscription prices are exclusive of applicable GST (typically 18%). Optional add-ons such as dedicated onboarding, custom API integrations, or WhatsApp Business API setup are quoted separately upon request.</p>
        <div className="mt-16 overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-6 py-4"><h2 className="text-lg font-semibold text-foreground">Plan Feature Comparison</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground"><tr><th className="px-6 py-3.5">Capability</th><th className="px-4 py-3.5 text-center">Starter</th><th className="px-4 py-3.5 text-center text-[#16875D] dark:text-[#2DBF91]">Professional</th><th className="px-4 py-3.5 text-center">Business</th><th className="px-4 py-3.5 text-center">Enterprise</th></tr></thead>
              <tbody className="divide-y divide-border text-xs">{COMPARISON_ROWS.map((row) => <tr key={row.label} className="hover:bg-muted/20"><td className="px-6 py-3.5 font-medium text-foreground">{row.label}</td>{[row.starter, row.pro, row.business, row.enterprise].map((val, idx) => <td key={idx} className="px-4 py-3.5 text-center">{val === true ? <Check className="mx-auto h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> : val === false ? <Minus className="mx-auto h-4 w-4 text-muted-foreground/40" /> : <span className="font-medium text-foreground">{val}</span>}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
