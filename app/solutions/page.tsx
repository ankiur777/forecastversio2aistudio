import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SOLUTIONS_LIST } from '@/lib/saas-types';

export default function SolutionsPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Solutions by Agency Type</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">Built for how Indian loan distribution teams actually operate</h1>
          <p className="mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">Whether you are an independent DSA advisor or a multi-branch master brokerage managing dozens of staff and connectors, your workflow scales inside the same workspace.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS_LIST.map((sol) => (
            <div key={sol.title} className="flex flex-col rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-md">
              <h2 className="text-xl font-semibold text-foreground">{sol.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{sol.subtitle}</p>
              <ul className="mt-5 flex-1 space-y-2.5 border-t border-border pt-4">{sol.points.map((pt) => <li key={pt} className="flex items-start gap-2.5 text-sm text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16875D] dark:text-[#2DBF91]" /><span>{pt}</span></li>)}</ul>
              <Link href="/book-demo" className="mt-6 inline-flex items-center text-xs font-semibold text-[#16875D] dark:text-[#2DBF91] hover:underline">Talk to us about {sol.title} <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
            </div>
          ))}
        </div>
      </section>
      <section className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div><h2 className="text-2xl font-bold tracking-tight text-foreground">Not sure which setup fits your team?</h2><p className="mt-1.5 text-sm text-muted-foreground">Share your loan categories, headcount, and branch count—we will map the right configuration.</p></div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Button asChild className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"><Link href="/register">Start Free Trial</Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Contact Sales</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}
