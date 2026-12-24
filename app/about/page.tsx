import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

const PRINCIPLES = [
  { title: 'Built for Indian Lending Reality', body: 'Multi-lender eligibility rules, FOIR math, CIBIL slabs, Sub-DSA payouts, and GST-aware billing are modelled directly for how Indian loan distribution works.' },
  { title: 'Zero Fake Numbers, Zero Guesswork', body: 'Every dashboard metric, conversion funnel, and commission variance report calculates live from real database records—never fabricated demo totals.' },
  { title: 'Operational Clarity for Owners', body: 'Unique employee Login IDs, role-scoped views, forced first-login password changes, and audit logs give agency owners control without friction.' },
];

export default function AboutPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">About Vidhata Finance</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-5xl">Modern operating software for India&apos;s loan advisory agencies</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">Most Direct Selling Agents still stitch together spreadsheets, WhatsApp chats, bank PDFs, and manual payout registers to run serious lending businesses. Vidhata Finance brings lead intake, policy matching, staff accountability, and commission reconciliation into one cohesive SaaS platform.</p>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Product Principles</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">{PRINCIPLES.map((p) => <div key={p.title} className="rounded-xl border border-border bg-card p-6"><h3 className="text-base font-semibold text-foreground">{p.title}</h3><p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{p.body}</p></div>)}</div>
        <div className="mt-14 rounded-xl border border-border bg-card p-8">
          <h2 className="text-xl font-bold text-foreground">Who we serve</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">Vidhata Finance supports independent loan advisors, growing DSA teams, master DSAs, Sub-DSA connector networks, and multi-branch agencies handling Home Loans, Personal Loans, Business Loans, Loans Against Property, and Mortgage Loans across India.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"><Link href="/book-demo">Book a Demo <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline"><Link href="/contact">Get in Touch</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}
