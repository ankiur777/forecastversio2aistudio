import { Check } from 'lucide-react';
import { EnquiryForm } from '@/components/marketing/enquiry-form';

const DEMO_TOPICS = ['End-to-end lead capture, assignment, and follow-up flow', 'AI document auto-fill into the multi-bank eligibility forecaster', 'Bank & NBFC policy database with verified lender links', 'Employee Login IDs, attendance, targets, and permissions', 'Commission tracking, Sub-DSA payouts, and variance reports', '13-tab business analytics suite with Excel, CSV, and PDF exports'];

export default function BookDemoPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Live Product Demo</p>
          <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">See Vidhata Finance tailored to your agency</h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground">Book a focused walkthrough covering the exact loan categories, team structure, and reporting workflows your agency handles every day.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <h2 className="text-lg font-semibold text-foreground">What we will cover</h2>
            <ul className="mt-5 space-y-3">{DEMO_TOPICS.map((topic) => <li key={topic} className="flex items-start gap-2.5 text-sm text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16875D] dark:text-[#2DBF91]" /><span>{topic}</span></li>)}</ul>
            <div className="mt-8 rounded-xl border border-border bg-card p-5 text-xs leading-relaxed text-muted-foreground">Prefer exploring at your own pace? You can also create a trial agency workspace directly from the registration page with zero sales call required.</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 sm:p-8 lg:col-span-3">
            <h2 className="text-lg font-semibold text-foreground">Request a demo slot</h2>
            <p className="mb-6 mt-1 text-xs text-muted-foreground">Share your preferred date and team size so we can prepare relevant loan product examples.</p>
            <EnquiryForm enquiryType="demo" submitLabel="Request Live Demo" showPreferredDate showTeamSize subjectPlaceholder="e.g. Demo for Home Loan & LAP team" messageLabel="Goals for the demo" messagePlaceholder="Which loan products, number of branches, or commission workflows should we focus on?" />
          </div>
        </div>
      </section>
    </div>
  );
}
