'use client';

import { useState } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Article = { id: string; category: string; title: string; readTime: string; excerpt: string; sections: Array<{ heading: string; body: string }> };
const ARTICLES: Article[] = [
  { id: 'dsa-commission-reconciliation', category: 'Finance', title: 'How to Stop Commission Leakage Across Multiple Banks and NBFCs', readTime: '5 min read', excerpt: 'A practical framework for reconciling expected payout slabs against actual bank credit notes every month.', sections: [{ heading: '1. Record expected payouts at sanction, not settlement', body: 'Logging the expected payout percentage and amount immediately upon disbursement creates a clean baseline for every file.' }, { heading: '2. Track every status between Expected and Received', body: 'Separate files into Expected, Submitted to Bank, Approved, Received, Paid, and Disputed so aging disputes stay visible.' }, { heading: '3. Audit variance at the lender-product level', body: 'Compare expected minus received commission grouped by bank and loan category to catch missed volume-bonus thresholds.' }] },
  { id: 'sub-dsa-profitability', category: 'Operations', title: 'Measuring True Net Profit Per Sub-DSA and Connector', readTime: '4 min read', excerpt: 'High disbursement volume does not guarantee healthy margins. Here is how to track net agency earnings accurately.', sections: [{ heading: 'Gross volume can be misleading', body: 'Evaluate Sub-DSA performance using Bank Commission Received minus Payable Sub-DSA Payout minus direct expenses.' }, { heading: 'Assign clear internal managers', body: 'Mapping every connector to an internal relationship manager improves turnaround time and partner retention.' }] },
  { id: 'foir-eligibility-basics', category: 'Lending', title: 'Speeding Up Multi-Bank Eligibility Checks Without Guesswork', readTime: '6 min read', excerpt: 'Why standardizing borrower income extraction and FOIR checks cuts login-to-sanction turnaround times.', sections: [{ heading: 'Standardize documents before checking lenders', body: 'Organizing mandatory KYC, salary slips, ITR, GST returns, and bank statements by loan category prevents avoidable lender rejections.' }, { heading: 'Compare total cost, not just headline rates', body: 'Always inspect minimum and maximum interest slabs, CIBIL-based pricing bands, processing fees, and floating vs fixed terms.' }] },
  { id: 'employee-accountability', category: 'Teams', title: 'Designing Clean Employee Access and Target Tracking for Growing Agencies', readTime: '4 min read', excerpt: 'Move away from shared logins and establish clear daily KPIs without micromanagement.', sections: [{ heading: 'Never share a single CRM password across staff', body: 'Provision unique Login IDs and require password changes on first sign-in so customer records stay protected and auditable.' }, { heading: 'Balance leading and lagging indicators', body: 'Track daily activity alongside final disbursements and commission collected.' }] },
];

export default function BlogPage() {
  const [selected, setSelected] = useState<Article | null>(null);
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card"><div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Insights & Playbooks</p><h1 className="mt-2.5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Resources for Indian DSA agency owners</h1><p className="mt-3 max-w-2xl text-base text-muted-foreground">Practical operational guides on commission reconciliation, Sub-DSA margins, lender matching, and team accountability.</p></div></section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2">{ARTICLES.map((art) => <article key={art.id} className="flex flex-col rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-md"><div className="flex items-center justify-between text-xs text-muted-foreground"><span className="font-semibold text-[#16875D] dark:text-[#2DBF91]">{art.category}</span><span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {art.readTime}</span></div><h2 className="mt-3 text-xl font-semibold leading-snug text-foreground">{art.title}</h2><p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{art.excerpt}</p><div className="mt-5"><Button variant="outline" size="sm" onClick={() => setSelected(art)} className="text-xs">Read article <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button></div></article>)}</div>
      </section>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">{selected ? (<><DialogHeader><div className="text-xs font-semibold text-[#16875D] dark:text-[#2DBF91]">{selected.category} · {selected.readTime}</div><DialogTitle className="mt-1 text-xl leading-snug">{selected.title}</DialogTitle><DialogDescription>{selected.excerpt}</DialogDescription></DialogHeader><div className="mt-4 space-y-5 text-sm leading-relaxed">{selected.sections.map((sec) => <div key={sec.heading}><h3 className="font-semibold text-foreground">{sec.heading}</h3><p className="mt-1.5 text-muted-foreground">{sec.body}</p></div>)}</div></>) : null}</DialogContent>
      </Dialog>
    </div>
  );
}
