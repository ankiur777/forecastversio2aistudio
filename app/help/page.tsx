'use client';

import { useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { EnquiryForm } from '@/components/marketing/enquiry-form';
import { FAQ_ITEMS } from '@/lib/saas-types';

const GUIDE_SECTIONS = [
  { title: 'Getting Started & Workspace Setup', summary: 'Register your agency, complete the 7-step onboarding wizard, configure branches, and invite employees with unique Login IDs.' },
  { title: 'Leads, Borrowers & Loan Pipeline', summary: 'Capture enquiries, track borrower history, manage follow-up reminders, and move applications through bank queries to disbursement.' },
  { title: 'AI Document Auto-Fill & Eligibility', summary: 'Select a loan category, upload mandatory KYC and income proofs, and auto-populate the existing eligibility forecast form.' },
  { title: 'Banks, NBFCs & Verified Policies', summary: 'Audit interest slabs, processing fees, CIBIL conditions, and official bank product URLs before sharing recommendations.' },
  { title: 'Commissions, Sub-DSAs & Analytics', summary: 'Log expected vs received lender payouts, track connector margins, and export Excel, CSV, or PDF business reports.' },
  { title: 'Roles, Security & Access Control', summary: 'Understand Main Admin permissions, employee login isolation, forced password changes, and per-user report export controls.' },
];

export default function HelpPage() {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filteredGuides = q ? GUIDE_SECTIONS.filter((g) => g.title.toLowerCase().includes(q) || g.summary.toLowerCase().includes(q)) : GUIDE_SECTIONS;
  const filteredFaqs = q ? FAQ_ITEMS.filter((f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)) : FAQ_ITEMS;

  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-5xl px-4 py-14 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Help Centre</p>
          <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">How can we help your agency today?</h1>
          <div className="relative mx-auto mt-6 max-w-lg"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search guides and FAQs..." className="h-11 bg-background pl-10 text-sm" aria-label="Search help centre" /></div>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold text-foreground">Quick-Start Guides</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{filteredGuides.map((guide) => <div key={guide.title} className="rounded-xl border border-border bg-card p-5"><BookOpen className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /><h3 className="mt-3 text-sm font-semibold text-foreground">{guide.title}</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{guide.summary}</p></div>)}</div>
        <div className="mt-16"><h2 className="text-xl font-bold text-foreground">Frequently Asked Questions</h2><Accordion type="single" collapsible className="mt-5 rounded-xl border border-border bg-card px-5">{filteredFaqs.map((item, idx) => <AccordionItem key={item.q} value={`faq-${idx}`} className={idx === filteredFaqs.length - 1 ? 'border-b-0' : ''}><AccordionTrigger className="text-left text-sm font-medium text-foreground">{item.q}</AccordionTrigger><AccordionContent className="text-sm leading-relaxed text-muted-foreground">{item.a}</AccordionContent></AccordionItem>)}</Accordion></div>
        <div className="mt-16 rounded-xl border border-border bg-card p-6 sm:p-8"><h2 className="text-lg font-semibold text-foreground">Still need assistance?</h2><p className="mb-6 mt-1 text-xs text-muted-foreground">Submit a support ticket and our team will respond directly.</p><EnquiryForm enquiryType="support" submitLabel="Submit Support Ticket" subjectPlaceholder="e.g. Need help adding branch managers" messageLabel="Describe the issue" messagePlaceholder="Include the module name and what you expected to happen." /></div>
      </section>
    </div>
  );
}
