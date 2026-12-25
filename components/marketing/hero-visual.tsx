'use client';

import { useState } from 'react';
import { BarChart3, FileCheck2, Landmark, LayoutDashboard, Users, Wallet } from 'lucide-react';

const LENSES = [
  { id: 'pipeline', label: 'Pipeline', icon: BarChart3 },
  { id: 'match', label: 'Bank Match', icon: FileCheck2 },
  { id: 'payout', label: 'Payouts', icon: Wallet },
] as const;

type LensId = (typeof LENSES)[number]['id'];

const MONTHLY_BARS = [
  { m: 'Jul', h: 38, d: 24 },
  { m: 'Aug', h: 46, d: 31 },
  { m: 'Sep', h: 52, d: 38 },
  { m: 'Oct', h: 64, d: 47 },
  { m: 'Nov', h: 72, d: 55 },
  { m: 'Dec', h: 86, d: 68 },
];

const LENDER_FITS = [
  { name: 'SBI Home Loan', score: 94, rate: '8.50%', note: 'Floating · Low fee' },
  { name: 'HDFC Bank', score: 88, rate: '8.65%', note: 'Fast digital login' },
  { name: 'ICICI Bank', score: 82, rate: '8.75%', note: 'Flexible FOIR' },
  { name: 'Axis Bank', score: 74, rate: '8.90%', note: 'Top-up eligible' },
];

const PAYOUT_ROWS = [
  { label: 'Home Loan', expected: 100, received: 92, color: 'bg-[#0B3D2E] dark:bg-[#2DBF91]' },
  { label: 'Business Loan', expected: 80, received: 68, color: 'bg-[#16875D] dark:bg-[#2DBF91]/80' },
  { label: 'Personal Loan', expected: 58, received: 55, color: 'bg-[#2DBF91]' },
  { label: 'LAP / Mortgage', expected: 74, received: 61, color: 'bg-[#718078]' },
];

export function HeroVisual() {
  const [active, setActive] = useState<LensId>('pipeline');

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_24px_60px_-28px_rgba(11,61,46,0.3)]">
      {/* Top chrome bar */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 text-xs sm:gap-2">
          <span className="shrink-0 font-semibold tracking-tight text-[#0B3D2E] dark:text-[#2DBF91]">VITTVEDA</span>
          <span className="shrink-0 text-muted-foreground/40">/</span>
          <span className="truncate text-muted-foreground">Agency Workspace</span>
        </div>
        <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-muted-foreground">Illustrative preview</span>
      </div>

      <div className="grid sm:grid-cols-12">
        {/* Mini forest-green navigation rail matching the real app */}
        <div className="hidden flex-col justify-between bg-[#0B3D2E] p-3 text-white sm:col-span-3 sm:flex">
          <div className="space-y-1">
            {[
              { id: 'pipeline' as const, label: 'Overview', icon: LayoutDashboard },
              { id: 'match' as const, label: 'Eligibility', icon: Landmark },
              { id: 'payout' as const, label: 'Payouts', icon: Wallet },
            ].map((item) => {
              const Icon = item.icon;
              const isAct = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActive(item.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium transition-colors ${
                    isAct ? 'bg-[#2DBF91]/20 text-white' : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${isAct ? 'text-[#2DBF91]' : 'text-white/50'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
            <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] text-white/40">
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Team &amp; CRM</span>
            </div>
          </div>
          <div className="rounded-lg bg-[#073629] p-2.5 text-[10px] text-white/65">
            <div className="font-semibold text-[#2DBF91]">5 Loan Types</div>
            <div className="mt-0.5 text-white/55">13 Analytics Views</div>
          </div>
        </div>

        {/* Interactive visual viewport */}
        <div className="min-w-0 p-3.5 sm:col-span-9 sm:p-5">
          {/* Mobile switcher */}
          <div className="mb-4 flex items-center gap-1 rounded-lg bg-muted/60 p-1 sm:hidden">
            {LENSES.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setActive(l.id)}
                className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  active === l.id ? 'bg-[#0B3D2E] text-white' : 'text-muted-foreground'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          {active === 'pipeline' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                <div className="min-w-0 rounded-lg border border-border bg-background p-2.5 sm:p-3">
                  <div className="truncate text-[10px] text-muted-foreground">Active Files</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-foreground sm:text-lg">148</div>
                </div>
                <div className="min-w-0 rounded-lg border border-[#2DBF91]/35 bg-[#E5F7F0]/60 p-2.5 dark:bg-[#2DBF91]/15 sm:p-3">
                  <div className="truncate text-[10px] text-[#0B3D2E]/75 dark:text-[#86E6C6]">Disbursed</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91] sm:text-lg">₹4.8 Cr</div>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-background p-2.5 sm:p-3">
                  <div className="truncate text-[10px] text-muted-foreground">Conversion</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-foreground sm:text-lg">28.4%</div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-3 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px]">
                  <span className="font-semibold text-foreground">Monthly Applications vs Disbursements</span>
                  <div className="flex shrink-0 items-center gap-3 text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#0B3D2E] dark:bg-[#2DBF91]/45" />Apps</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#2DBF91]" />Disbursed</span>
                  </div>
                </div>
                <div className="flex h-36 items-end justify-between gap-1.5 pt-2 sm:gap-2.5">
                  {MONTHLY_BARS.map((b) => (
                    <div key={b.m} className="group flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-28 w-full items-end justify-center gap-1">
                        <div
                          className="w-2.5 rounded-t bg-[#0B3D2E]/85 transition-all duration-200 group-hover:bg-[#0B3D2E] dark:bg-[#2DBF91]/40 sm:w-3.5"
                          style={{ height: `${b.h}%` }}
                        />
                        <div
                          className="w-2.5 rounded-t bg-[#2DBF91] transition-all duration-200 group-hover:bg-[#16875D] sm:w-3.5"
                          style={{ height: `${b.d}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground">{b.m}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sparkline trend strip */}
              <div className="overflow-hidden rounded-xl border border-border bg-background px-4 py-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Approval velocity trend</span>
                  <span className="font-mono font-semibold tabular-nums text-[#16875D] dark:text-[#2DBF91]">Faster TAT</span>
                </div>
                <svg viewBox="0 0 320 44" className="h-10 w-full" aria-hidden="true">
                  <defs>
                    <linearGradient id="vvHeroGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2DBF91" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#2DBF91" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0,36 L40,30 L85,33 L130,22 L175,24 L220,14 L265,16 L320,6 L320,44 L0,44 Z"
                    fill="url(#vvHeroGrad)"
                  />
                  <path
                    d="M0,36 L40,30 L85,33 L130,22 L175,24 L220,14 L265,16 L320,6"
                    fill="none"
                    stroke="#16875D"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          ) : null}

          {active === 'match' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-xs sm:px-3.5">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">Sample Borrower · Home Loan</div>
                  <div className="text-[11px] tabular-nums text-muted-foreground">₹50L request · Net income ₹1.45L/mo · CIBIL 782</div>
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold text-[#16875D] dark:text-[#2DBF91]">FOIR 38%</span>
              </div>

              <div className="space-y-2.5">
                {LENDER_FITS.map((l) => (
                  <div key={l.name} className="rounded-xl border border-border bg-background p-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground">{l.name}</span>
                        <span className="mx-1.5 hidden text-muted-foreground/40 sm:inline">·</span>
                        <span className="block text-[11px] text-muted-foreground sm:inline">{l.note}</span>
                      </div>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91]">{l.rate}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0B3D2E] to-[#2DBF91] transition-[width] duration-300"
                          style={{ width: `${l.score}%` }}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground sm:w-14">{l.score}% fit</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {active === 'payout' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                <div className="min-w-0 rounded-lg border border-border bg-background p-2.5 sm:p-3">
                  <div className="truncate text-[10px] text-muted-foreground">Expected</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-foreground sm:text-lg">₹6.4L</div>
                </div>
                <div className="min-w-0 rounded-lg border border-[#2DBF91]/35 bg-[#E5F7F0]/60 p-2.5 dark:bg-[#2DBF91]/15 sm:p-3">
                  <div className="truncate text-[10px] text-[#0B3D2E]/75 dark:text-[#86E6C6]">Received</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91] sm:text-lg">₹5.5L</div>
                </div>
                <div className="min-w-0 rounded-lg border border-[#D99A32]/30 bg-[#D99A32]/10 p-2.5 sm:p-3">
                  <div className="truncate text-[10px] text-[#8F6012] dark:text-[#F0C87A]">Pending</div>
                  <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-[#8F6012] dark:text-[#F0C87A] sm:text-lg">₹0.9L</div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-background p-3 sm:p-4">
                <div className="text-[11px] font-semibold text-foreground">Expected vs Received by Product</div>
                {PAYOUT_ROWS.map((r) => (
                  <div key={r.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-foreground">{r.label}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{r.received}% received</span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-[#0B3D2E]/15 dark:bg-white/10" style={{ width: `${r.expected}%` }} />
                      <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ${r.color}`} style={{ width: `${r.received}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
