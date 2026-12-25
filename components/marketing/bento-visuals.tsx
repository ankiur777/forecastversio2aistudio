'use client';

import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, Globe, Layers, MessageSquare, Share2, Users } from 'lucide-react';

/* 1. Interactive Lead Capture Routing Visual */
const SOURCES = [
  { id: 'website', label: 'Website Forms', sub: 'API & embeds', icon: Globe, y: 24, routed: 'Round-Robin Desk' },
  { id: 'meta', label: 'Meta Lead Ads', sub: 'FB & Instagram', icon: Share2, y: 68, routed: 'Inside Sales Team' },
  { id: 'google', label: 'Google Ads', sub: 'Search lead forms', icon: Layers, y: 112, routed: 'High-Intent Queue' },
  { id: 'whatsapp', label: 'WhatsApp', sub: 'Official Business API', icon: MessageSquare, y: 156, routed: 'Instant Callback' },
];

export function LeadRoutingVisual() {
  const [selected, setSelected] = useState('website');
  const active = SOURCES.find((s) => s.id === selected) || SOURCES[0];

  return (
    <div className="border-b border-border bg-[#F5F8F6] p-4 dark:bg-[#073629]/70 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-12 sm:items-center">
        <div className="grid grid-cols-2 gap-2 sm:col-span-5 sm:grid-cols-1">
          {SOURCES.map((s) => {
            const Icon = s.icon;
            const isAct = s.id === selected;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s.id)}
                className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all duration-150 sm:gap-2.5 sm:px-3 ${
                  isAct
                    ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white shadow-sm dark:border-[#2DBF91]'
                    : 'border-border bg-card text-foreground hover:border-[#2DBF91]/50'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${isAct ? 'text-[#2DBF91]' : 'text-[#16875D] dark:text-[#2DBF91]'}`} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{s.label}</div>
                  <div className={`truncate text-[10px] ${isAct ? 'text-white/70' : 'text-muted-foreground'}`}>{s.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* SVG curved connector lines */}
        <div className="hidden sm:col-span-2 sm:flex sm:items-center sm:justify-center">
          <svg viewBox="0 0 80 180" className="h-44 w-full" aria-hidden="true">
            {SOURCES.map((s) => {
              const isAct = s.id === selected;
              return (
                <path
                  key={s.id}
                  d={`M0,${s.y} C40,${s.y} 40,90 80,90`}
                  fill="none"
                  stroke={isAct ? '#2DBF91' : '#C8D6CE'}
                  strokeWidth={isAct ? 2.5 : 1.25}
                  className="transition-all duration-200 dark:stroke-white/20"
                  style={isAct ? { stroke: '#2DBF91' } : undefined}
                />
              );
            })}
          </svg>
        </div>

        <div className="space-y-2.5 sm:col-span-5">
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted-foreground">
              <span>CRM Ingestion Engine</span>
              <span className="font-mono text-[#16875D] dark:text-[#2DBF91]">Deduped</span>
            </div>
            <div className="mt-2 text-xs font-semibold text-foreground">{active.label} → {active.routed}</div>
            <div className="mt-3 space-y-1.5 text-[11px] text-muted-foreground">
              <div className="flex items-center justify-between gap-2 rounded bg-muted/60 px-2.5 py-1.5">
                <span className="min-w-0">Mobile duplicate check</span>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
              </div>
              <div className="flex items-center justify-between gap-2 rounded bg-muted/60 px-2.5 py-1.5">
                <span className="min-w-0">Campaign ID saved</span>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
              </div>
              <div className="flex items-center justify-between gap-2 rounded bg-muted/60 px-2.5 py-1.5">
                <span className="inline-flex min-w-0 items-center gap-1"><Users className="h-3 w-3 shrink-0" /> Assigned to officer</span>
                <span className="shrink-0 font-mono text-[10px] text-[#0B3D2E] dark:text-[#2DBF91]">VF-EMP</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 2. Interactive AI Document Extraction Visual */
const DOCS = [
  {
    id: 'pan',
    label: 'PAN / KYC',
    fields: [
      { k: 'Document Type', v: 'PAN Card' },
      { k: 'Holder Name', v: 'Matched to Lead' },
      { k: 'Date of Birth', v: 'Verified for Age' },
    ],
    foirImpact: 24,
    status: 'Ready for review',
  },
  {
    id: 'salary',
    label: 'Salary Slip',
    fields: [
      { k: 'Net Income', v: 'Extracted Monthly' },
      { k: 'Employer Type', v: 'Salaried Cat-A' },
      { k: 'Deductions', v: 'PF & PT Split' },
    ],
    foirImpact: 42,
    status: 'Feeds FOIR engine',
  },
  {
    id: 'bank',
    label: 'Bank Stmt',
    fields: [
      { k: 'Active EMIs', v: 'Auto-detected' },
      { k: 'Avg. Balance', v: '6-month trend' },
      { k: 'Cheque Bounces', v: 'Flagged if any' },
    ],
    foirImpact: 68,
    status: 'Policy check ready',
  },
];

export function DocumentFlowVisual() {
  const [docId, setDocId] = useState('salary');
  const current = DOCS.find((d) => d.id === docId) || DOCS[0];

  return (
    <div className="border-b border-border bg-[#F5F8F6] p-4 dark:bg-[#073629]/70 sm:p-5">
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-border/70 bg-card p-1">
        {DOCS.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDocId(d.id)}
            className={`flex-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors sm:px-2 ${
              docId === d.id
                ? 'bg-[#0B3D2E] text-white dark:bg-[#2DBF91] dark:text-[#06241B]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        <div className="rounded-xl border border-border bg-card p-3 shadow-sm sm:p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
              {current.label} Extraction
            </span>
            <span className="font-mono text-[10px] text-[#16875D] dark:text-[#2DBF91]">{current.status}</span>
          </div>
          <div className="space-y-1.5">
            {current.fields.map((f) => (
              <div key={f.k} className="flex items-center justify-between gap-2 rounded-md bg-muted/55 px-2.5 py-1.5 text-[11px]">
                <span className="min-w-0 text-muted-foreground">{f.k}</span>
                <span className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground">
                  <ArrowRight className="h-2.5 w-2.5 text-[#2DBF91]" /> {f.v}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">Eligibility profile completeness</span>
            <span className="font-mono font-semibold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91]">{current.foirImpact}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0B3D2E] to-[#2DBF91] transition-[width] duration-300"
              style={{ width: `${current.foirImpact}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* 3. Interactive Commission Waterfall Visual */
const CHANNELS = [
  {
    id: 'direct',
    label: 'Direct Bank',
    bars: [
      { name: 'Gross', pct: 100, val: '₹1,20,000', cls: 'bg-[#0B3D2E] dark:bg-[#2DBF91]' },
      { name: 'TDS', pct: 12, val: '-₹6,000', cls: 'bg-[#D99A32]' },
      { name: 'Team', pct: 28, val: '-₹24,000', cls: 'bg-[#718078]' },
      { name: 'Net', pct: 75, val: '₹90,000', cls: 'bg-[#2DBF91]' },
    ],
  },
  {
    id: 'urban',
    label: 'Urban Money',
    bars: [
      { name: 'Gross', pct: 100, val: '₹95,000', cls: 'bg-[#0B3D2E] dark:bg-[#2DBF91]' },
      { name: 'TDS', pct: 10, val: '-₹4,750', cls: 'bg-[#D99A32]' },
      { name: 'Sub-DSA', pct: 34, val: '-₹28,500', cls: 'bg-[#718078]' },
      { name: 'Net', pct: 65, val: '₹61,750', cls: 'bg-[#2DBF91]' },
    ],
  },
];

export function CommissionWaterfallVisual() {
  const [channelId, setChannelId] = useState('direct');
  const ch = CHANNELS.find((c) => c.id === channelId) || CHANNELS[0];

  return (
    <div className="border-b border-border bg-[#F5F8F6] p-4 dark:bg-[#073629]/70 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-foreground">Payout Split Preview</span>
        <div className="flex gap-1 rounded-lg border border-border/70 bg-card p-0.5">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannelId(c.id)}
              className={`rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                channelId === c.id
                  ? 'bg-[#0B3D2E] text-white dark:bg-[#2DBF91] dark:text-[#06241B]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card px-2.5 py-4 shadow-sm sm:p-4">
        <div className="flex h-36 items-end justify-between gap-1.5 sm:gap-3">
          {ch.bars.map((b) => (
            <div key={b.name} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="whitespace-nowrap font-mono text-[9px] font-semibold tabular-nums text-foreground sm:text-[10px]">{b.val}</span>
              <div className="flex h-24 w-full items-end justify-center">
                <div
                  className={`w-full max-w-[44px] rounded-t-md transition-[height] duration-300 ${b.cls}`}
                  style={{ height: `${b.pct}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground">{b.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
