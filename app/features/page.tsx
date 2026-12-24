import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PLATFORM_FEATURES } from '@/lib/saas-types';

const CATEGORIES = ['Acquisition', 'Operations', 'Intelligence', 'Lenders', 'Finance', 'Teams', 'Network', 'Communication', 'Analytics', 'CRM'];

export default function FeaturesPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Platform Capabilities</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">Every workflow your DSA agency runs, in one connected platform</h1>
          <p className="mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">From capturing raw borrower enquiries to verifying bank policies, tracking staff targets, and reconciling lender payouts—Vidhata Finance replaces disconnected spreadsheets with a structured operating system.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"><Link href="/register">Start Free Trial <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/book-demo">Book a Live Demo</Link></Button>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border pb-4 text-xs font-medium text-muted-foreground">{CATEGORIES.map((cat) => <span key={cat}>{cat}</span>)}</div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_FEATURES.map((feat) => (
            <div key={feat.num} className="flex flex-col rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-md">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground"><span className="font-mono tabular-nums text-[#16875D] dark:text-[#2DBF91]">{feat.num}</span><span>{feat.category}</span></div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">{feat.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{feat.summary}</p>
              <p className="mt-4 border-t border-border pt-3 text-xs font-medium text-foreground">Outcome: <span className="font-normal text-muted-foreground">{feat.outcome}</span></p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
