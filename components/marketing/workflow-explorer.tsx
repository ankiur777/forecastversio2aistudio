'use client';

import { useState } from 'react';
import { Check, CheckCircle2, ChevronRight } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Capture Leads Automatically',
    shortDesc: 'Website, Meta Ads, Google Ads, WhatsApp & partner webhooks',
    detail: 'Route enquiries from digital campaigns, referrals, walk-ins, and partner DSAs straight into one deduplicated queue with automatic employee assignment.',
    highlights: ['Duplicate mobile detection', 'Source & campaign attribution', 'Instant employee routing rules'],
    visualTitle: 'Lead Ingestion Funnel (Illustrative)',
  },
  {
    num: '02',
    title: 'Match Eligible Lenders',
    shortDesc: 'Document auto-fill, FOIR checks & multi-bank comparison',
    detail: 'Extract PAN, Aadhaar, salary slips, and bank statements with server-side AI assistance to compare eligibility across Indian banks and NBFCs.',
    highlights: ['Built-in EMI & FOIR engines', 'Structured policy rules per lender', 'Official bank product links'],
    visualTitle: 'Lender Fit Comparison (Illustrative)',
  },
  {
    num: '03',
    title: 'Submit & Track Applications',
    shortDesc: 'Logins, bank queries, sanctions & aging alerts',
    detail: 'Move qualified borrowers through every bank stage with clear ownership, manual call logs, follow-up reminders, and WhatsApp communication templates.',
    highlights: ['Chronological call history', 'Follow-up scheduling & alerts', 'Aging visibility per pending file'],
    visualTitle: 'Active Pipeline Board (Illustrative)',
  },
  {
    num: '04',
    title: 'Reconcile Bank Payouts',
    shortDesc: 'Expected vs received commission statements & Sub-DSA margin',
    detail: 'Track payouts exclusively on disbursed files. Upload Excel or CSV bank statements to surface variance, TDS deductions, and employee payable shares.',
    highlights: ['Partner & Urban Money ledger', 'Discrepancy flagging before review', 'CSV & Excel reconciliation exports'],
    visualTitle: 'Statement Reconciliation Preview',
  },
  {
    num: '05',
    title: 'Scale Branches & Teams',
    shortDesc: 'Individual Login IDs, attendance, daily targets & 13 reports',
    detail: 'Assign branch permissions and staff credentials without sharing passwords, monitor daily call/application KPIs, and export role-gated analytics.',
    highlights: ['Unique VF-EMP Login IDs', 'Daily attendance & KPI targets', '13 live analytics & CAC reports'],
    visualTitle: 'Multi-Branch Performance (Illustrative)',
  },
];

function StepVisual({ num }: { num: string }) {
  if (num === '01') {
    const stages = [
      { label: 'Incoming Enquiries', count: '1,240', pct: 100, cls: 'bg-[#0B3D2E] dark:bg-[#2DBF91]/40' },
      { label: 'Deduplicated Leads', count: '1,098', pct: 88, cls: 'bg-[#0B3D2E]/85 dark:bg-[#2DBF91]/60' },
      { label: 'Auto-Assigned', count: '1,098', pct: 88, cls: 'bg-[#16875D]' },
      { label: 'Contacted Same Day', count: '912', pct: 74, cls: 'bg-[#2DBF91]' },
    ];
    return (
      <div className="space-y-3">
        {stages.map((s) => (
          <div key={s.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-foreground">{s.label}</span>
              <span className="font-mono font-semibold tabular-nums text-muted-foreground">{s.count}</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full transition-[width] duration-300 ${s.cls}`} style={{ width: `${s.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (num === '02') {
    const banks = [
      { bank: 'SBI', product: 'Home Loan', rate: '8.50%', fit: 94 },
      { bank: 'HDFC Bank', product: 'Home Loan', rate: '8.65%', fit: 89 },
      { bank: 'ICICI Bank', product: 'LAP', rate: '9.40%', fit: 82 },
      { bank: 'Kotak Bank', product: 'Home Loan', rate: '8.70%', fit: 78 },
    ];
    return (
      <div className="grid gap-2.5 sm:grid-cols-2">
        {banks.map((b) => (
          <div key={b.bank} className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">{b.bank}</span>
              <span className="font-mono font-semibold tabular-nums text-[#16875D] dark:text-[#2DBF91]">{b.rate}</span>
            </div>
            <div className="text-[11px] text-muted-foreground">{b.product}</div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-gradient-to-r from-[#0B3D2E] to-[#2DBF91]" style={{ width: `${b.fit}%` }} />
              </div>
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{b.fit}%</span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (num === '03') {
    const cols = [
      { stage: 'Login Done', count: 14, cards: ['File #241 · ₹45L', 'File #244 · ₹18L'] },
      { stage: 'Processing', count: 22, cards: ['File #238 · ₹1.1Cr', 'File #240 · ₹32L'] },
      { stage: 'Sanctioned', count: 9, cards: ['File #231 · ₹72L', 'File #235 · ₹25L'] },
      { stage: 'Disbursed', count: 18, cards: ['File #220 · ₹54L', 'File #227 · ₹65L'] },
    ];
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {cols.map((c, idx) => (
          <div key={c.stage} className="min-w-0 rounded-lg border border-border bg-card p-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-foreground">{c.stage}</span>
              <span className="font-mono tabular-nums text-muted-foreground">{c.count}</span>
            </div>
            <div className="space-y-1.5">
              {c.cards.map((card) => (
                <div
                  key={card}
                  className={`rounded-md border px-2 py-1.5 font-mono text-[10px] tabular-nums ${
                    idx === 3
                      ? 'border-[#2DBF91]/35 bg-[#E5F7F0]/70 text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]'
                      : 'border-border bg-background text-muted-foreground'
                  }`}
                >
                  {card}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (num === '04') {
    const rows = [
      { ref: 'UTR-88412', lender: 'HDFC Bank', exp: '₹42,000', rec: '₹42,000', status: 'Matched' },
      { ref: 'UTR-88447', lender: 'Urban Money', exp: '₹31,500', rec: '₹29,925', status: 'TDS Applied' },
      { ref: 'UTR-88491', lender: 'ICICI Bank', exp: '₹58,000', rec: '₹51,000', status: 'Variance' },
    ];
    return (
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.ref} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-xs sm:px-3.5">
            <div>
              <div className="font-semibold text-foreground">{r.lender}</div>
              <div className="font-mono text-[10px] text-muted-foreground">{r.ref}</div>
            </div>
            <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] text-muted-foreground">Exp {r.exp}</div>
                <div className="font-semibold text-foreground">Rec {r.rec}</div>
              </div>
              <span className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                r.status === 'Matched'
                  ? 'text-[#16875D] dark:text-[#2DBF91]'
                  : r.status === 'Variance'
                  ? 'text-[#D95353]'
                  : 'text-[#D99A32]'
              }`}>
                <CheckCircle2 className="h-3 w-3" /> {r.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const branches = [
    { city: 'Mumbai HQ', vol: '₹2.4 Cr', pct: 92 },
    { city: 'Bengaluru', vol: '₹1.9 Cr', pct: 74 },
    { city: 'Pune Branch', vol: '₹1.4 Cr', pct: 58 },
    { city: 'Delhi NCR', vol: '₹1.7 Cr', pct: 68 },
  ];
  return (
    <div className="flex h-44 items-end justify-between gap-1.5 rounded-lg border border-border bg-card px-2.5 pb-4 pt-6 sm:gap-3 sm:px-4">
      {branches.map((b) => (
        <div key={b.city} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="whitespace-nowrap font-mono text-[9px] font-semibold tabular-nums text-foreground sm:text-[10px]">{b.vol}</span>
          <div className="flex h-24 w-full items-end justify-center">
            <div
              className="w-full max-w-[48px] rounded-t-md bg-gradient-to-t from-[#0B3D2E] to-[#2DBF91] transition-[height] duration-300"
              style={{ height: `${b.pct}%` }}
            />
          </div>
          <span className="max-w-full truncate text-[9px] text-muted-foreground sm:text-[10px]">{b.city}</span>
        </div>
      ))}
    </div>
  );
}

export function WorkflowExplorer() {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = STEPS[activeIdx] || STEPS[0];

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
      <div className="min-w-0 space-y-2 lg:col-span-5">
        {STEPS.map((step, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`group flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all duration-150 sm:px-4 sm:py-3.5 ${
                active
                  ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white shadow-[0_8px_20px_-12px_rgba(11,61,46,0.45)] dark:border-[#2DBF91] dark:bg-[#0B3D2E]'
                  : 'border-border bg-card text-foreground hover:border-[#2DBF91]/50 hover:bg-accent/50'
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className={`font-mono text-xs font-bold tabular-nums pt-0.5 ${active ? 'text-[#2DBF91]' : 'text-[#16875D] dark:text-[#2DBF91]'}`}>
                  {step.num}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{step.title}</div>
                  <div className={`mt-0.5 truncate text-xs ${active ? 'text-white/75' : 'text-muted-foreground'}`}>
                    {step.shortDesc}
                  </div>
                </div>
              </div>
              <ChevronRight className={`h-4 w-4 shrink-0 transition-transform duration-150 ${active ? 'translate-x-0.5 text-[#2DBF91]' : 'text-muted-foreground'}`} />
            </button>
          );
        })}
      </div>

      <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_16px_rgba(11,61,46,0.06)] lg:col-span-7">
        <div className="border-b border-border bg-[#F5F8F6] p-4 dark:bg-[#073629]/70 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono font-semibold text-[#16875D] dark:text-[#2DBF91]">Step {current.num} of 05</span>
            <span>{current.visualTitle}</span>
          </div>
          <StepVisual num={current.num} />
        </div>
        <div className="p-4 sm:p-6">
          <h3 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">{current.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{current.detail}</p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-3">
            {current.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-xs text-foreground">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
