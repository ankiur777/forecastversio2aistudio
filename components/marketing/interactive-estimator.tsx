'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Preset = {
  id: string;
  label: string;
  amount: number;
  rate: number;
  tenure: number;
  payout: number;
};

const PRESETS: Preset[] = [
  { id: 'home', label: 'Home Loan', amount: 5000000, rate: 8.6, tenure: 20, payout: 0.7 },
  { id: 'personal', label: 'Personal Loan', amount: 800000, rate: 11.5, tenure: 5, payout: 2.0 },
  { id: 'business', label: 'Business Loan', amount: 2500000, rate: 14.0, tenure: 5, payout: 2.25 },
  { id: 'lap', label: 'LAP / Mortgage', amount: 10000000, rate: 9.75, tenure: 15, payout: 1.0 },
];

function fmtINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

function fmtCompact(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`;
  return fmtINR(n);
}

export function InteractiveEstimator() {
  const [activePreset, setActivePreset] = useState('home');
  const [amount, setAmount] = useState(5000000);
  const [rate, setRate] = useState(8.6);
  const [tenure, setTenure] = useState(20);
  const [payout, setPayout] = useState(0.7);

  function applyPreset(p: Preset) {
    setActivePreset(p.id);
    setAmount(p.amount);
    setRate(p.rate);
    setTenure(p.tenure);
    setPayout(p.payout);
  }

  const calc = useMemo(() => {
    const monthlyRate = rate / 12 / 100;
    const months = tenure * 12;
    const emi =
      monthlyRate === 0
        ? amount / months
        : (amount * monthlyRate * Math.pow(1 + monthlyRate, months)) /
          (Math.pow(1 + monthlyRate, months) - 1);
    const totalPayable = emi * months;
    const totalInterest = totalPayable - amount;
    const principalPct = totalPayable > 0 ? Math.round((amount / totalPayable) * 100) : 50;
    const estCommission = (amount * payout) / 100;
    return { emi, totalPayable, totalInterest, principalPct, interestPct: 100 - principalPct, estCommission };
  }, [amount, rate, tenure, payout]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_12px_rgba(11,61,46,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E5F7F0] text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#2DBF91]">
            <Calculator className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">Interactive EMI &amp; DSA Payout Estimator</h3>
            <p className="text-xs text-muted-foreground">Slide values to preview monthly borrower EMI and estimated agency payout.</p>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-border/70 bg-muted/60 p-0.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {PRESETS.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-card text-[#0B3D2E] shadow-sm dark:text-[#2DBF91]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 p-4 sm:gap-8 sm:p-6 lg:grid-cols-12 lg:p-8">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="est-amount" className="font-medium text-foreground">Loan Amount</label>
              <span className="font-mono font-semibold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91]">{fmtCompact(amount)}</span>
            </div>
            <input
              id="est-amount"
              type="range"
              min={500000}
              max={50000000}
              step={100000}
              value={amount}
              onChange={(e) => { setAmount(Number(e.target.value)); setActivePreset(''); }}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#0B3D2E] dark:accent-[#2DBF91]"
            />
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>₹5 L</span>
              <span>₹2.5 Cr</span>
              <span>₹5 Cr</span>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <label htmlFor="est-rate" className="font-medium text-foreground">Interest Rate (p.a.)</label>
                <span className="font-mono font-semibold tabular-nums text-foreground">{rate.toFixed(2)}%</span>
              </div>
              <input
                id="est-rate"
                type="range"
                min={7.5}
                max={18}
                step={0.05}
                value={rate}
                onChange={(e) => { setRate(Number(e.target.value)); setActivePreset(''); }}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#0B3D2E] dark:accent-[#2DBF91]"
              />
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
                <span>7.5%</span>
                <span>18%</span>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <label htmlFor="est-tenure" className="font-medium text-foreground">Loan Tenure</label>
                <span className="font-mono font-semibold tabular-nums text-foreground">{tenure} yrs</span>
              </div>
              <input
                id="est-tenure"
                type="range"
                min={1}
                max={30}
                step={1}
                value={tenure}
                onChange={(e) => { setTenure(Number(e.target.value)); setActivePreset(''); }}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#0B3D2E] dark:accent-[#2DBF91]"
              />
              <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
                <span>1 yr</span>
                <span>30 yrs</span>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <label htmlFor="est-payout" className="font-medium text-foreground">Assumed Agency Payout Rate</label>
              <span className="font-mono font-semibold tabular-nums text-[#16875D] dark:text-[#2DBF91]">{payout.toFixed(2)}%</span>
            </div>
            <input
              id="est-payout"
              type="range"
              min={0.25}
              max={3.5}
              step={0.05}
              value={payout}
              onChange={(e) => { setPayout(Number(e.target.value)); setActivePreset(''); }}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#2DBF91]"
            />
            <div className="mt-1 flex items-center justify-between gap-2 text-[10px] tabular-nums text-muted-foreground sm:text-[11px]">
              <span className="shrink-0">0.25%</span>
              <span className="text-center">Illustrative DSA commission %</span>
              <span className="shrink-0">3.50%</span>
            </div>
          </div>

          <div className="pt-1">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>Principal ({calc.principalPct}%)</span>
              <span>Total Interest ({calc.interestPct}%)</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="bg-[#0B3D2E] transition-[width] duration-200 dark:bg-[#2DBF91]"
                style={{ width: `${calc.principalPct}%` }}
              />
              <div
                className="bg-[#2DBF91]/60 transition-[width] duration-200 dark:bg-[#2DBF91]/30"
                style={{ width: `${calc.interestPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-border bg-background p-4 sm:p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="rounded-lg bg-[#E5F7F0] p-4 dark:bg-[#2DBF91]/15">
              <div className="text-xs font-medium text-[#0B3D2E]/80 dark:text-[#86E6C6]">Estimated Monthly EMI</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums tracking-tight text-[#0B3D2E] dark:text-[#2DBF91] sm:text-3xl">
                {fmtINR(calc.emi)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-3.5">
                <div className="text-[11px] text-muted-foreground">Total Interest</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
                  {fmtCompact(calc.totalInterest)}
                </div>
              </div>
              <div className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-3.5">
                <div className="text-[11px] text-muted-foreground">Total Payable</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
                  {fmtCompact(calc.totalPayable)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#2DBF91]/35 bg-card p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                <span>Est. Agency Commission</span>
                <span className="font-mono tabular-nums">{payout.toFixed(2)}% of loan</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#16875D] dark:text-[#2DBF91] sm:text-xl">
                {fmtINR(calc.estCommission)}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Pre-TDS estimate for illustration only. Actual payouts depend on bank agreements.
              </p>
            </div>
          </div>

          <Button asChild className="w-full">
            <Link href="/register">
              Track Payouts &amp; Check Bank Fit <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
