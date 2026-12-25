import Link from 'next/link';
import { ArrowRight, BarChart3, Lock, MessageSquare, Plug, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { CommissionWaterfallVisual, DocumentFlowVisual, LeadRoutingVisual } from '@/components/marketing/bento-visuals';
import { HeroVisual } from '@/components/marketing/hero-visual';
import { InteractiveEstimator } from '@/components/marketing/interactive-estimator';
import { ProductShowcase } from '@/components/marketing/product-showcase';
import { SolutionsExplorer } from '@/components/marketing/solutions-explorer';
import { WorkflowExplorer } from '@/components/marketing/workflow-explorer';
import { FAQ_ITEMS } from '@/lib/saas-types';

const LOAN_CATEGORIES = [
  'Home Loans',
  'Personal Loans',
  'Business Loans',
  'Loan Against Property',
  'Mortgage Loans',
  'Sub-DSA Connector Ledgers',
];

const SECONDARY_MODULES = [
  { num: '04', title: 'Bank & NBFC Policy Database', desc: 'Maintain interest slabs, processing fees, CIBIL rules, and verified official bank links in one directory.', icon: BarChart3 },
  { num: '05', title: 'WhatsApp & Call Logging', desc: 'Log every customer callback manually and connect official WhatsApp Business templates for consistent follow-ups.', icon: MessageSquare },
  { num: '06', title: 'Auto Lead Capture Webhooks', desc: 'Ingest enquiries from website forms, Meta Lead Ads, Google Ads, and external DSA partners automatically.', icon: Plug },
];

export default function HomePage() {
  return (
    <div className="overflow-x-clip bg-background">
      {/* 1. Hero Section */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:gap-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:py-20">
          <div className="min-w-0 lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">
              Built for Indian DSA Loan Agencies
            </p>
            <h1 className="mt-3 text-balance text-3xl font-bold leading-[1.1] tracking-tight text-foreground sm:text-5xl sm:leading-[1.08]">
              The Operating System for Modern Loan Agencies
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:mt-5 sm:text-base">
              Manage borrower leads, match multi-bank eligibility with AI document extraction, track applications to disbursement, run team targets, and reconcile lender commissions in one secure platform.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center">
              <Button asChild size="lg" className="w-full bg-[#0B3D2E] px-6 text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82] sm:w-auto">
                <Link href="/register">Start Free Trial <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full px-6 sm:w-auto">
                <Link href="/book-demo">Book a Live Demo</Link>
              </Button>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground sm:mt-8 sm:gap-x-6">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Role-based access
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> PostgreSQL RLS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Multi-branch ready
              </span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <HeroVisual />
          </div>
        </div>
      </section>

      {/* 2. Supported Loan Categories Strip */}
      <section className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span className="font-semibold text-foreground">Core Lending Workflows</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-x-5">
            {LOAN_CATEGORIES.map((cat) => (
              <span key={cat} className="whitespace-nowrap">{cat}</span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Visual Asymmetric Bento Capabilities */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">Platform Capabilities</p>
            <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Visual clarity across leads, eligibility, and bank payouts
            </h2>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/features">Explore all 12 modules <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
          </Button>
        </div>

        <div className="mt-8 grid gap-5 sm:mt-10 sm:gap-6 lg:grid-cols-12">
          {/* Featured wide visual card */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_10px_rgba(11,61,46,0.04)] lg:col-span-7">
            <LeadRoutingVisual />
            <div className="p-4 sm:p-6">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono font-semibold text-[#16875D] dark:text-[#2DBF91]">01</span>
                <span>Acquisition &amp; CRM</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Automated Lead Capture &amp; Smart Routing
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Capture borrower enquiries from website forms, Meta Lead Ads, Google Ads, WhatsApp, and partner webhooks into one deduplicated queue with automatic employee assignment.
              </p>
            </div>
          </div>

          {/* Right tall visual card */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_10px_rgba(11,61,46,0.04)] lg:col-span-5">
            <DocumentFlowVisual />
            <div className="p-4 sm:p-6">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono font-semibold text-[#16875D] dark:text-[#2DBF91]">02</span>
                <span>Intelligence</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                AI Document Extraction &amp; Eligibility
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Classify KYC and income proofs server-side, review extracted values before saving, and match policy fit across lenders with transparent FOIR calculations.
              </p>
            </div>
          </div>

          {/* Bottom left visual card */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_10px_rgba(11,61,46,0.04)] lg:col-span-5">
            <CommissionWaterfallVisual />
            <div className="p-4 sm:p-6">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono font-semibold text-[#16875D] dark:text-[#2DBF91]">03</span>
                <span>Finance &amp; Payouts</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Commission Reconciliation &amp; Margins
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Compare expected payouts against actual bank credit statements, track TDS and Urban Money cases, and verify Sub-DSA connector profit per disbursed loan.
              </p>
            </div>
          </div>

          {/* Bottom right stacked capability rows */}
          <div className="flex min-w-0 flex-col justify-between gap-4 lg:col-span-7">
            {SECONDARY_MODULES.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.num}
                  className="flex flex-1 items-start gap-3.5 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-[#2DBF91]/45 sm:gap-4 sm:p-5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5F7F0] text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#2DBF91]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-[#16875D] dark:text-[#2DBF91]">{m.num}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-foreground">{m.title}</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{m.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Interactive Loan EMI & DSA Payout Estimator */}
      <section className="border-y border-border bg-card/60 py-12 sm:py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 max-w-2xl sm:mb-8">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">
              <Sparkles className="h-3.5 w-3.5" /> Try It Live
            </p>
            <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Model borrower EMI and agency commission in seconds
            </h2>
          </div>
          <InteractiveEstimator />
        </div>
      </section>

      {/* 5. Interactive Product Showcase */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-24">
        <div className="mb-6 max-w-2xl sm:mb-8">
          <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">Inside the Product</p>
          <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            Explore every workspace module
          </h2>
        </div>
        <ProductShowcase />
      </section>

      {/* 6. Interactive 5-Step Workflow Explorer */}
      <section className="border-y border-border bg-card/60 py-12 sm:py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl sm:mb-10">
            <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">How It Works</p>
            <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              From first enquiry to reconciled commission
            </h2>
          </div>
          <WorkflowExplorer />
        </div>
      </section>

      {/* 7. Solutions Filter & Team Showcase */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">Solutions</p>
            <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Designed for every stage of DSA growth
            </h2>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/solutions">View all solutions <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
          </Button>
        </div>
        <SolutionsExplorer />
      </section>

      {/* 8. FAQ Accordion */}
      <section className="border-t border-border bg-card py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-medium tracking-wide text-[#16875D] dark:text-[#2DBF91]">FAQ</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Frequently asked questions</h2>
          </div>
          <Accordion type="single" collapsible className="mt-8 rounded-xl border border-border bg-background px-4 sm:mt-10 sm:px-5">
            {FAQ_ITEMS.map((item, idx) => (
              <AccordionItem key={item.q} value={`item-${idx}`} className={idx === FAQ_ITEMS.length - 1 ? 'border-b-0' : ''}>
                <AccordionTrigger className="text-left text-sm font-medium text-foreground">{item.q}</AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* 9. Final Forest-Green CTA */}
      <section className="border-t border-[#073629] bg-[#0B3D2E] py-12 text-white dark:bg-[#061A14] sm:py-16">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <h2 className="text-balance text-2xl font-bold tracking-tight sm:text-3xl">
              Ready to modernize your DSA agency?
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/75">
              Start a free trial workspace or request a tailored walkthrough for your loan products and team size.
            </p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
            <Button asChild size="lg" className="w-full bg-[#2DBF91] text-[#06241B] hover:bg-[#25AD82] sm:w-auto">
              <Link href="/register">Start Free Trial <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto">
              <Link href="/pricing">View Plans</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
