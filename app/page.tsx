import Link from 'next/link';
import { ArrowRight, Check, Lock, ShieldCheck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ProductShowcase } from '@/components/marketing/product-showcase';
import { FAQ_ITEMS, PLATFORM_FEATURES, SOLUTIONS_LIST } from '@/lib/saas-types';

const WORKFLOW_STEPS = [
  { num: '01', title: 'Capture Leads', desc: 'Log enquiries from digital ads, referrals, WhatsApp, or walk-ins in one queue.' },
  { num: '02', title: 'Match Lenders', desc: 'Extract borrower documents and evaluate fit across Indian banks and NBFCs.' },
  { num: '03', title: 'Submit & Track', desc: 'Monitor logins, bank queries, sanctions, and pending aging in real time.' },
  { num: '04', title: 'Reconcile Payouts', desc: 'Verify expected vs received bank commissions and Sub-DSA payable margins.' },
  { num: '05', title: 'Scale Teams', desc: 'Manage branches, staff Login IDs, daily targets, and 13 live analytics views.' },
];

export default function HomePage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Built for Indian DSA Loan Agencies</p>
            <h1 className="mt-4 text-4xl font-bold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-[54px]">The Complete Operating System for Modern Loan Agencies</h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">Manage borrower leads, match multi-bank eligibility with AI document extraction, track applications through disbursement, manage staff targets, and reconcile lender commissions—all in one secure SaaS platform.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-[#0B3D2E] px-6 text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"><Link href="/register">Start Free Trial <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
              <Button asChild size="lg" variant="outline" className="px-6"><Link href="/book-demo">Book a Live Demo</Link></Button>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Role-based access</span>
              <span className="inline-flex items-center gap-1.5"><Lock className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> PostgreSQL RLS</span>
              <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Multi-branch ready</span>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-background p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-border pb-3 text-xs"><span className="font-semibold text-foreground">Agency Workspace Preview</span><span className="font-mono text-[11px] text-muted-foreground">Illustrative layout</span></div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[{ label: 'Loan Categories', val: '5 Core' }, { label: 'Analytics Views', val: '13 Tabs' }, { label: 'Export Formats', val: 'XLSX / PDF' }, { label: 'Access Control', val: 'RBAC + ID' }].map((item) => (
                  <div key={item.label} className="rounded-lg border border-border bg-card p-3.5"><div className="text-[11px] text-muted-foreground">{item.label}</div><div className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">{item.val}</div></div>
                ))}
              </div>
              <div className="mt-4 rounded-lg border border-border bg-card p-3.5 text-xs">
                <div className="flex items-center justify-between font-medium text-foreground"><span>Supported Workflows</span><span className="text-[#16875D] dark:text-[#2DBF91]">End-to-End</span></div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">Home Loan · Personal Loan · Business Loan · LAP · Mortgage Loan · Sub-DSA Connector Ledger</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Platform Capabilities</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Twelve core modules built for lending distribution</h2></div>
          <Button asChild variant="outline" size="sm"><Link href="/features">Explore all features <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link></Button>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_FEATURES.map((feat) => (
            <div key={feat.num} className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md">
              <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="font-mono tabular-nums font-semibold text-[#16875D] dark:text-[#2DBF91]">{feat.num}</span><span>{feat.category}</span></div>
              <h3 className="mt-3 text-base font-semibold text-foreground">{feat.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{feat.summary}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card/50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Inside the Product</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Explore every workspace module</h2></div>
          <ProductShowcase />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">How It Works</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">From first enquiry to reconciled commission</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map((s) => (
            <div key={s.num} className="rounded-xl border border-border bg-card p-5"><span className="font-mono text-sm font-bold text-[#16875D] dark:text-[#2DBF91]">{s.num}</span><h3 className="mt-3 text-sm font-semibold text-foreground">{s.title}</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.desc}</p></div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Solutions</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Designed for every stage of DSA growth</h2></div>
            <Button asChild variant="outline" size="sm"><Link href="/solutions">View all solutions <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link></Button>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {SOLUTIONS_LIST.map((sol) => (
              <div key={sol.title} className="rounded-xl border border-border bg-background p-5">
                <h3 className="text-base font-semibold text-foreground">{sol.title}</h3>
                <p className="mt-1.5 text-xs text-muted-foreground">{sol.subtitle}</p>
                <ul className="mt-4 space-y-2 text-xs text-foreground">{sol.points.map((pt) => <li key={pt} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" /><span>{pt}</span></li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Customer Stories</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Space reserved for verified agency partners</h2>
        <p className="mt-2 text-xs text-muted-foreground">Demo placeholder slots below illustrate the customer showcase layout — replace with verified agency quotes before commercial launch.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[{ role: 'Demo Slot · Home Loan Agency', city: 'Tier-1 City Agency' }, { role: 'Demo Slot · Multi-Branch Master DSA', city: 'Regional Brokerage' }, { role: 'Demo Slot · Sub-DSA Network', city: 'Connector-Led Desk' }].map((slot) => (
            <div key={slot.role} className="rounded-xl border border-dashed border-border bg-card p-6">
              <p className="text-sm italic leading-relaxed text-muted-foreground">&ldquo;Verified customer testimonial slot showcasing real turnaround time, commission visibility, or team productivity outcomes.&rdquo;</p>
              <div className="mt-4 border-t border-border pt-3 text-xs"><div className="font-semibold text-foreground">{slot.role}</div><div className="text-muted-foreground">{slot.city}</div></div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-card py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">FAQ</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Frequently asked questions</h2></div>
          <Accordion type="single" collapsible className="mt-10 rounded-xl border border-border bg-background px-5">
            {FAQ_ITEMS.map((item, idx) => (
              <AccordionItem key={item.q} value={`item-${idx}`} className={idx === FAQ_ITEMS.length - 1 ? 'border-b-0' : ''}>
                <AccordionTrigger className="text-left text-sm font-medium text-foreground">{item.q}</AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section className="border-t border-border bg-[#0B3D2E] py-16 text-white dark:bg-[#061A14]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Ready to modernize your DSA agency?</h2><p className="mt-2 max-w-xl text-sm text-white/75">Start a free trial workspace or request a tailored walkthrough for your loan products and team size.</p></div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Button asChild size="lg" className="bg-[#2DBF91] text-[#06241B] hover:bg-[#25AD82]"><Link href="/register">Start Free Trial <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link href="/pricing">View Plans</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}
