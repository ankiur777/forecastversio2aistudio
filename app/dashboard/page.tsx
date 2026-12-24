'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, BarChart3, Calculator, CalendarCheck, Eye, EyeOff, FileSearch, Loader2, RefreshCw, SlidersHorizontal, Sparkles, UserCheck, Users, Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import type { AnalyticsResponse, DatePreset } from '@/lib/analytics-types';

type WidgetId = 'kpis' | 'commissions' | 'pipeline' | 'employees' | 'banks' | 'quick_actions';
type WidgetConfig = { id: WidgetId; label: string; visible: boolean };
const STORAGE_KEY = 'vf-dashboard-widgets-v1';
const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'kpis', label: 'Core KPI Summary', visible: true },
  { id: 'commissions', label: 'Commission Snapshot', visible: true },
  { id: 'pipeline', label: 'Active Loan Pipeline', visible: true },
  { id: 'employees', label: 'Employee Performance', visible: true },
  { id: 'banks', label: 'Bank Performance', visible: true },
  { id: 'quick_actions', label: 'Quick Actions', visible: true },
];

function fmtINR(amount: number) {
  return Number.isFinite(amount) ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount) : '₹0';
}

function loadSavedWidgets(): WidgetConfig[] {
  if (typeof window === 'undefined') return DEFAULT_WIDGETS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGETS;
    const parsed = JSON.parse(raw) as WidgetConfig[];
    if (!Array.isArray(parsed)) return DEFAULT_WIDGETS;
    const validIds = new Set(DEFAULT_WIDGETS.map((w) => w.id));
    const filtered = parsed.filter((w) => w && validIds.has(w.id));
    const present = new Set(filtered.map((w) => w.id));
    return [...filtered, ...DEFAULT_WIDGETS.filter((w) => !present.has(w.id))];
  } catch { return DEFAULT_WIDGETS; }
}

function DashboardContent() {
  const { user, apiFetch } = useAuth();
  const [preset, setPreset] = useState<DatePreset>('month');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => { setWidgets(loadSavedWidgets()); }, []);
  const persistWidgets = useCallback((next: WidgetConfig[]) => { setWidgets(next); try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {} }, []);
  const fetchDashboard = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await apiFetch(`/api/analytics?preset=${encodeURIComponent(preset)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json?.error || 'Could not load dashboard metrics.'); return; }
      setData(json as AnalyticsResponse);
    } catch { setError('Network error while loading live dashboard data.'); }
    finally { setLoading(false); }
  }, [preset, apiFetch]);

  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

  function moveWidget(idx: number, dir: -1 | 1) {
    const target = idx + dir; if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets]; const tmp = copy[idx]; copy[idx] = copy[target]; copy[target] = tmp; persistWidgets(copy);
  }
  function toggleWidget(id: WidgetId) { persistWidgets(widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))); }

  const conversionRate = useMemo(() => { const leads = data?.overview?.total_leads || 0; const disb = data?.overview?.total_disbursements || 0; return leads === 0 ? 0 : Math.round((disb / leads) * 1000) / 10; }, [data]);
  const ov = data?.overview; const comm = data?.commissions; const isAdmin = user?.role === 'Super Admin';

  function renderWidget(id: WidgetId) {
    switch (id) {
      case 'kpis':
        return (
          <div key={id} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Leads', value: ov ? ov.total_leads.toLocaleString('en-IN') : '—', sub: `${ov?.total_qualified_leads ?? 0} qualified` },
              { label: 'Active Applications', value: ov ? ov.pending_applications.toLocaleString('en-IN') : '—', sub: `${ov?.total_applications ?? 0} total submitted` },
              { label: 'Disbursement Volume', value: ov ? fmtINR(ov.total_disbursement_amount) : '—', sub: `${ov?.total_disbursements ?? 0} disbursed files`, highlight: true },
              { label: 'Conversion Rate', value: ov ? `${conversionRate}%` : '—', sub: `Revenue: ${ov ? fmtINR(ov.total_business_revenue) : '—'}` },
            ].map((kpi) => (
              <Card key={kpi.label} className={kpi.highlight ? 'border-[#2DBF91]/35 bg-[#E5F7F0]/40 dark:border-[#2DBF91]/25 dark:bg-[#2DBF91]/10' : ''}>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-medium text-muted-foreground">{kpi.label}</CardDescription>
                  <CardTitle className={`font-mono text-2xl font-bold tabular-nums tracking-tight ${kpi.highlight ? 'text-[#0B3D2E] dark:text-[#2DBF91]' : 'text-foreground'}`}>{kpi.value}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-xs text-muted-foreground tabular-nums">{kpi.sub}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        );
      case 'commissions':
        return (
          <Card key={id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <CardTitle className="text-base">Commission &amp; Revenue Snapshot</CardTitle>
                <CardDescription className="text-xs">Expected vs received lender payouts for the selected period.</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/commissions">Manage Payouts <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { l: 'Expected', v: comm ? fmtINR(comm.expected_total) : '—', c: 'text-foreground' },
                  { l: 'Received', v: comm ? fmtINR(comm.received_total) : '—', c: 'text-[#16875D] dark:text-[#2DBF91]' },
                  { l: 'Pending', v: comm ? fmtINR(comm.pending_total) : '—', c: 'text-[#D99A32]' },
                  { l: 'Variance', v: comm ? fmtINR(comm.variance_total) : '—', c: 'text-foreground' },
                ].map((x) => (
                  <div key={x.l} className="rounded-lg border border-border/80 bg-background px-4 py-3.5">
                    <div className="text-xs text-muted-foreground">{x.l}</div>
                    <div className={`mt-1 font-mono text-lg font-semibold tabular-nums ${x.c}`}>{x.v}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      case 'pipeline':
        return (
          <Card key={id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <CardTitle className="text-base">Active Loan Pipeline</CardTitle>
                <CardDescription className="text-xs">Oldest pending applications requiring follow-up.</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/crm/pipeline">Open Pipeline <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              {!data?.pending || data.pending.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">No pending applications in this date range.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Customer</th>
                        <th className="px-3 py-2.5 font-semibold">Loan Type</th>
                        <th className="px-3 py-2.5 font-semibold">Bank</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Aging</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {data.pending.slice(0, 6).map((row) => (
                        <tr key={row.id} className="transition-colors hover:bg-accent/40">
                          <td className="px-3 py-2.5 font-medium text-foreground">{row.customer_name}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{row.loan_category}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{row.bank_name}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{fmtINR(row.application_amount)}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{row.current_status}</td>
                          <td className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${row.severity === 'critical' ? 'text-[#D95353]' : row.severity === 'warning' ? 'text-[#D99A32]' : 'text-muted-foreground'}`}>{row.pending_days}d</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        );
      case 'employees':
        return (
          <Card key={id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <CardTitle className="text-base">Employee Performance</CardTitle>
                <CardDescription className="text-xs">Live lead, disbursement, and conversion summary by team member.</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/reports">Full Report <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              {!data?.employees || data.employees.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">No employee activity recorded for this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Employee</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Leads</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Disbursed</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Volume</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Conv.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {data.employees.slice(0, 6).map((emp) => (
                        <tr key={emp.id} className="transition-colors hover:bg-accent/40">
                          <td className="px-3 py-2.5 font-medium text-foreground">{emp.name}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{emp.leads_assigned}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{emp.disbursements}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{fmtINR(emp.disbursement_amount)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{emp.conversion_rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        );
      case 'banks':
        return (
          <Card key={id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <CardTitle className="text-base">Bank &amp; NBFC Performance</CardTitle>
                <CardDescription className="text-xs">Approval rate and disbursement volume across lenders.</CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/lenders">Lenders <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              {!data?.banks || data.banks.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">No bank submissions recorded for this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Lender</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Apps</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Sanctions</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Approval</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Disbursed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {data.banks.slice(0, 6).map((b) => (
                        <tr key={b.bank_name} className="transition-colors hover:bg-accent/40">
                          <td className="px-3 py-2.5 font-medium text-foreground">{b.bank_name}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{b.applications}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{b.sanctions}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[#16875D] dark:text-[#2DBF91]">{b.approval_rate}%</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{fmtINR(b.disbursement_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        );
      case 'quick_actions':
        return (
          <Card key={id}>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Quick Actions</CardTitle>
              <CardDescription className="text-xs">Jump straight into daily loan advisory workflows.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { href: '/ai-assistant', label: 'AI Assistant', icon: Sparkles },
                  { href: '/forecast', label: 'New Loan Forecast', icon: FileSearch },
                  { href: '/crm/leads', label: 'Leads & Customers', icon: Users },
                  { href: '/crm/followups', label: 'Follow-ups', icon: CalendarCheck },
                  { href: '/calculators', label: 'EMI & FOIR Calculators', icon: Calculator },
                  { href: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
                  { href: isAdmin ? '/employees' : '/commissions', label: isAdmin ? 'Manage Employees' : 'My Commissions', icon: isAdmin ? UserCheck : Wallet },
                ].map((act) => (
                  <Link
                    key={act.href}
                    href={act.href}
                    className="group flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium text-foreground transition-colors hover:border-[#2DBF91]/50 hover:bg-accent"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E5F7F0] text-[#0B3D2E] transition-colors group-hover:bg-[#0B3D2E] group-hover:text-white dark:bg-[#2DBF91]/15 dark:text-[#2DBF91] dark:group-hover:bg-[#2DBF91] dark:group-hover:text-[#06241B]">
                      <act.icon className="h-4 w-4" />
                    </span>
                    <span className="truncate">{act.label}</span>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Welcome back{user?.name ? `, ${user.name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live overview of leads, active loan applications, disbursements, and commissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={preset} onValueChange={(v) => setPreset(v as DatePreset)}>
            <SelectTrigger className="h-9 w-[148px] bg-card text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="last_month">Last Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>
          <Button asChild variant="outline" size="sm" className="h-9 text-xs">
            <Link href="/ai-assistant"><Sparkles className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" /> AI Assistant</Link>
          </Button>
          <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => setCustomizing((c) => !c)}>
            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" /> Customize
          </Button>
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={fetchDashboard} aria-label="Refresh dashboard">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {customizing ? (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Widget Layout Preferences</CardTitle>
              <Button variant="ghost" size="sm" className="text-xs" onClick={() => persistWidgets(DEFAULT_WIDGETS)}>Reset Default</Button>
            </div>
            <CardDescription className="text-xs">Reorder or hide dashboard widgets. Saved automatically for this browser.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {widgets.map((w, idx) => (
                <div key={w.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <span className={w.visible ? 'font-medium text-foreground' : 'text-muted-foreground line-through'}>{w.label}</span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={idx === 0} onClick={() => moveWidget(idx, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={idx === widgets.length - 1} onClick={() => moveWidget(idx, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => toggleWidget(w.id)} aria-label="Toggle visibility">
                      {w.visible ? <Eye className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" /> : <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-[#D95353]/30 bg-[#D95353]/10 px-4 py-3 text-xs text-[#B43838] dark:text-[#F49A9A]">{error}</div>
      ) : null}

      {loading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-[#2DBF91]" /></div>
      ) : (
        <div className="space-y-6">{widgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}</div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return <RequireAuth><DashboardContent /></RequireAuth>;
}
