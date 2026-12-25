'use client';

import { useMemo, useState } from 'react';
import { Building2, Check, Shield, UserCheck, Users } from 'lucide-react';
import { SOLUTIONS_LIST } from '@/lib/saas-types';

type FilterId = 'all' | 'solo' | 'teams' | 'network';

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'All Stages' },
  { id: 'solo', label: 'Solo & Consultants' },
  { id: 'teams', label: 'Growing Teams' },
  { id: 'network', label: 'Multi-Branch & Networks' },
];

const ROLES = [
  {
    id: 'owner',
    label: 'Main Admin',
    code: 'VF-ADMIN-000',
    icon: Shield,
    scope: 'Full Console · All Branches · Commission Rules · Settings',
    metrics: [
      { label: 'Branches', val: 'All' },
      { label: 'Exports', val: 'XLSX / PDF' },
      { label: 'Payouts', val: 'Reconcile' },
    ],
  },
  {
    id: 'manager',
    label: 'Branch / Sales Manager',
    code: 'VF-EMP-101',
    icon: Building2,
    scope: 'Team Pipeline · Daily Targets · Follow-up Audits',
    metrics: [
      { label: 'Visibility', val: 'Assigned Team' },
      { label: 'Targets', val: 'Live KPIs' },
      { label: 'Approvals', val: 'Escalations' },
    ],
  },
  {
    id: 'officer',
    label: 'Loan Officer',
    code: 'VF-EMP-204',
    icon: UserCheck,
    scope: 'Self-Scoped Leads · Call Logs · Eligibility Matching',
    metrics: [
      { label: 'Visibility', val: 'Own Files' },
      { label: 'Tools', val: 'FOIR + AI' },
      { label: 'Commissions', val: 'Own Share' },
    ],
  },
  {
    id: 'subdsa',
    label: 'Sub-DSA Partner',
    code: 'CONNECTOR',
    icon: Users,
    scope: 'Sourced Case Volume · Payable Margin · Status Tracking',
    metrics: [
      { label: 'Ledger', val: 'Net Margin' },
      { label: 'Tracking', val: 'Case-wise' },
      { label: 'Settlement', val: 'Verified' },
    ],
  },
];

function matchStage(title: string, filter: FilterId) {
  if (filter === 'all') return true;
  if (filter === 'solo') return title === 'Individual DSAs' || title === 'Loan Consultants';
  if (filter === 'teams') return title === 'DSA Agencies' || title === 'Master DSAs';
  return title === 'Sub-DSA Networks' || title === 'Multi-Branch Agencies';
}

export function SolutionsExplorer() {
  const [filter, setFilter] = useState<FilterId>('all');
  const [roleId, setRoleId] = useState('owner');
  const visible = useMemo(() => SOLUTIONS_LIST.filter((s) => matchStage(s.title, filter)), [filter]);
  const activeRole = ROLES.find((r) => r.id === roleId) || ROLES[0];

  return (
    <div className="space-y-8">
      {/* Interactive Role & Branch Hierarchy Visual */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_12px_rgba(11,61,46,0.05)] lg:grid lg:grid-cols-12">
        <div className="border-b border-border bg-[#0B3D2E] p-4 text-white sm:p-8 lg:col-span-7 lg:border-b-0 lg:border-r lg:border-[#073629]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:mb-5">
            <span className="font-medium text-[#2DBF91]">Role &amp; Access Topology</span>
            <span className="font-mono text-[10px] text-white/55">Click a role to inspect</span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const isAct = r.id === roleId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRoleId(r.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-all duration-150 sm:p-4 ${
                    isAct
                      ? 'border-[#2DBF91] bg-[#2DBF91]/18 text-white'
                      : 'border-white/10 bg-[#073629]/80 text-white/75 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isAct ? 'bg-[#2DBF91] text-[#06241B]' : 'bg-white/10 text-[#2DBF91]'}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{r.label}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-white/60">{r.code}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col justify-between p-4 sm:p-8 lg:col-span-5">
          <div>
            <p className="font-mono text-xs font-semibold text-[#16875D] dark:text-[#2DBF91]">{activeRole.code}</p>
            <h3 className="mt-1.5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{activeRole.label}</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{activeRole.scope}</p>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-border pt-5 sm:gap-3">
            {activeRole.metrics.map((m) => (
              <div key={m.label} className="min-w-0">
                <div className="break-words font-mono text-xs font-bold text-foreground sm:text-sm">{m.val}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex w-full flex-wrap items-center gap-1 rounded-lg border border-border/70 bg-muted/60 p-1 sm:w-fit">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 sm:px-3.5 ${
                active
                  ? 'bg-card text-[#0B3D2E] shadow-sm dark:text-[#2DBF91]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((sol) => (
          <div key={sol.title} className="rounded-xl border border-border bg-background p-5 transition-colors hover:border-[#2DBF91]/45">
            <h3 className="text-base font-semibold text-foreground">{sol.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{sol.subtitle}</p>
            <ul className="mt-4 space-y-2 text-xs text-foreground">
              {sol.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
