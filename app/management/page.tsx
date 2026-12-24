'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Loader2, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BankVerificationCentre } from '@/components/bank-verification-centre';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';

type Member = {
  id: string; name: string; employee_id: string | null; login_id: string | null; role: string;
  is_active: boolean; monthly_target_amount: number; daily_call_target: number; commission_pct: number;
  department: string | null; designation: string | null; reporting_manager_id: string | null;
};

type Lead = { id: string; assigned_to: string | null; status: string; created_at: string; required_loan_amount: number };
type CallLog = { id: string; lead_id: string; call_date: string; outcome: string };
type Doc = { id: string; lead_id: string; created_at: string };
type Application = { id: string; lead_id: string; application_status: string; approved_amount: number | null; created_at: string };
type Commission = { id: string; salesperson_id: string | null; expected_commission: number; paid_commission: number };

type Perf = {
  member: Member;
  assignedLeads: number;
  calls: number; callsToday: number; connectedToday: number;
  qualified: number; docs: number; docsToday: number;
  apps: number; appsToday: number;
  sanctioned: number; disbursed: number; disbursedAmount: number;
  expectedCommission: number; paidCommission: number;
  targetPct: number;
};

const DEFAULT_TARGETS = { calls: 50, connected: 25, qualified: 10, docs: 5, apps: 3 };
const todayStr = () => new Date().toISOString().slice(0, 10);
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

function ManagementDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('All');
  const [sortKey, setSortKey] = useState<'disbursedAmount' | 'apps' | 'calls' | 'targetPct'>('disbursedAmount');

  const { apiFetch } = useAuth();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/management/overview', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not load management metrics.');
      } else {
        setError(null);
        setMembers((data.members || []) as Member[]);
        setLeads((data.leads || []) as Lead[]);
        setCalls((data.calls || []) as CallLog[]);
        setDocs((data.docs || []) as Doc[]);
        setApps((data.apps || []) as Application[]);
        setCommissions((data.commissions || []) as Commission[]);
      }
    } catch {
      setError('Network error loading management data.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  const leadById = useMemo(() => new Map(leads.map(l => [l.id, l])), [leads]);

  const perf: Perf[] = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    if (period === 'daily') start.setHours(0, 0, 0, 0);
    else if (period === 'weekly') start.setDate(now.getDate() - now.getDay());
    else if (period === 'monthly') start.setDate(1), start.setHours(0, 0, 0, 0);
    else start.setMonth(0, 1), start.setHours(0, 0, 0, 0);
    const startStr = start.toISOString().slice(0, 10);
    const inPeriod = (dateStr: string) => dateStr.slice(0, 10) >= startStr;

    const appsByLead = new Map<string, Application[]>();
    for (const a of apps) {
      const list = appsByLead.get(a.lead_id) || [];
      list.push(a);
      appsByLead.set(a.lead_id, list);
    }
    return members.filter(m => m.role !== 'Super Admin').map(m => {
      const myLeads = leads.filter(l => l.assigned_to === m.id);
      const myLeadIds = new Set(myLeads.map(l => l.id));
      const myCalls = calls.filter(c => myLeadIds.has(c.lead_id));
      const myApps = apps.filter(a => myLeadIds.has(a.lead_id) && inPeriod(a.created_at));
      const disbursedAmount = myApps.filter(a => a.application_status === 'Disbursed').reduce((s, a) => s + Number(a.approved_amount || 0), 0);
      const myCommissions = commissions.filter(c => c.salesperson_id === m.id);
      const expected = myCommissions.reduce((s, c) => s + Number(c.expected_commission || 0), 0);
      const paid = myCommissions.reduce((s, c) => s + Number(c.paid_commission || 0), 0);
      const target = Number(m.monthly_target_amount || 0);
      return {
        member: m,
        assignedLeads: myLeads.length,
        calls: myCalls.filter(c => inPeriod(c.call_date)).length,
        callsToday: myCalls.filter(c => c.call_date === todayStr()).length,
        connectedToday: myCalls.filter(c => c.call_date === todayStr() && c.outcome === 'Connected').length,
        qualified: myLeads.filter(l => l.status === 'Interested').length,
        docs: docs.filter(d => myLeadIds.has(d.lead_id)).length,
        docsToday: docs.filter(d => myLeadIds.has(d.lead_id) && d.created_at.slice(0, 10) === todayStr()).length,
        apps: myApps.length,
        appsToday: myApps.filter(a => a.created_at.slice(0, 10) === todayStr()).length,
        sanctioned: myApps.filter(a => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed').length,
        disbursed: myApps.filter(a => a.application_status === 'Disbursed').length,
        disbursedAmount,
        expectedCommission: expected,
        paidCommission: paid,
        targetPct: target > 0 ? Math.min(100, Math.round((disbursedAmount / target) * 100)) : 0,
      };
    });
  }, [members, leads, calls, docs, apps, commissions, period]);

  const company = useMemo(() => {
    const today = todayStr();
    return {
      total: members.length,
      active: members.filter(m => m.is_active).length,
      inactive: members.filter(m => !m.is_active).length,
      totalLeads: leads.length,
      newToday: leads.filter(l => l.created_at.slice(0, 10) === today).length,
      callsToday: calls.filter(c => c.call_date === today).length,
      connectedToday: calls.filter(c => c.call_date === today && c.outcome === 'Connected').length,
      qualified: leads.filter(l => l.status === 'Interested').length,
      docs: docs.length,
      apps: apps.length,
      sanctioned: apps.filter(a => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed').length,
      disbursed: apps.filter(a => a.application_status === 'Disbursed').length,
      disbursedAmount: apps.filter(a => a.application_status === 'Disbursed').reduce((s, a) => s + Number(a.approved_amount || 0), 0),
      expectedCommission: commissions.reduce((s, c) => s + Number(c.expected_commission || 0), 0),
    };
  }, [members, leads, calls, docs, apps, commissions]);

  const kpi = useMemo(() => {
    const actual = {
      calls: company.callsToday,
      connected: company.connectedToday,
      qualified: perf.reduce((s, p) => s + p.docsToday, 0) + 0,
      docs: perf.reduce((s, p) => s + p.docsToday, 0),
      apps: perf.reduce((s, p) => s + p.appsToday, 0),
    };
    const mk = (label: string, target: number, value: number) => {
      const pct = target > 0 ? Math.round((value / target) * 100) : 0;
      return {
        label, target, value, remaining: Math.max(0, target - value), pct,
        status: value >= target ? 'Target Achieved' : value > 0 ? (pct >= 70 ? 'On Track' : 'Behind Target') : 'Target Not Started',
      };
    };
    return [
      mk('New Calls', DEFAULT_TARGETS.calls, actual.calls),
      mk('Connected Calls', DEFAULT_TARGETS.connected, actual.connected),
      mk('Qualified Leads', DEFAULT_TARGETS.qualified, company.qualified),
      mk('Documents Collected', DEFAULT_TARGETS.docs, actual.docs),
      mk('Applications Submitted', DEFAULT_TARGETS.apps, actual.apps),
    ];
  }, [company, perf]);

  const ranked = useMemo(() => {
    const rows = perf.filter(p => {
      if (search && !p.member.name.toLowerCase().includes(search.toLowerCase()) && !(p.member.employee_id || '').toLowerCase().includes(search.toLowerCase())) return false;
      if (teamFilter !== 'All' && p.member.department !== teamFilter) return false;
      return true;
    });
    rows.sort((a, b) => (b[sortKey] as number) - (a[sortKey] as number));
    return rows;
  }, [perf, search, teamFilter, sortKey]);

  function exportCsv() {
    const header = ['Employee ID', 'Name', 'Login ID', 'Role', 'Assigned Leads', `Calls (${period})`, 'Qualified', 'Docs Collected', `Applications (${period})`, 'Sanctions', 'Disbursements', 'Disbursement Amount', 'Expected Commission', 'Target %', 'Status'];
    const lines = ranked.map(p => [
      p.member.employee_id || p.member.login_id || '', p.member.name, p.member.login_id || '', p.member.role,
      p.assignedLeads, p.calls, p.qualified, p.docs, p.apps, p.sanctioned, p.disbursed,
      p.disbursedAmount, p.expectedCommission, p.targetPct + '%', p.member.is_active ? 'Active' : 'Inactive',
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `team-performance-${period}-${todayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Management Dashboard</h1>
          <p className="text-sm text-muted-foreground">Company-wide performance from real CRM activity — updated live.</p>
        </div>
        <div className="flex gap-2">
          <Select value={period} onValueChange={v => setPeriod(v as typeof period)}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent/50">
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { href: '/reports', label: 'Reports & Analytics' },
          { href: '/employees', label: 'Employees' },
          { href: '/teams', label: 'Teams' },
          { href: '/attendance', label: 'Attendance' },
          { href: '/targets', label: 'Daily Targets' },
          { href: '/commissions', label: 'Commissions' },
          { href: '/tasks', label: 'Tasks' },
          { href: '/settings', label: 'System Settings' },
        ].map(link => (
          <Link key={link.href} href={link.href} className="rounded-md border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-accent/50">
            {link.label}
          </Link>
        ))}
      </div>

      {error ? <Card className="border-red-200 bg-red-50"><CardContent className="py-3 text-sm text-red-700">{error}</CardContent></Card> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {[
          { label: 'Salespeople', value: `${company.active}/${company.total}`, sub: `${company.inactive} inactive` },
          { label: 'Total Leads', value: company.totalLeads, sub: `${company.newToday} today` },
          { label: 'Calls Today', value: company.callsToday, sub: `${company.connectedToday} connected` },
          { label: 'Qualified Leads', value: company.qualified },
          { label: 'Applications', value: company.apps, sub: `${company.sanctioned} sanctioned` },
          { label: 'Disbursed', value: company.disbursed, sub: inr(company.disbursedAmount) },
          { label: 'Expected Commission', value: inr(company.expectedCommission) },
        ].map(t => (
          <Card key={t.label}>
            <CardContent className="py-3">
              <div className="text-xs font-medium text-muted-foreground">{t.label}</div>
              <div className="text-lg font-bold tracking-tight">{t.value}</div>
              {t.sub ? <div className="text-xs text-muted-foreground">{t.sub}</div> : null}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Sales KPI Tracker (company-wide)</CardTitle>
          <CardDescription>Default configurable targets — computed from actual activity records</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {kpi.map(k => (
            <div key={k.label} className="rounded-lg border p-3">
              <div className="text-xs font-medium text-muted-foreground">{k.label}</div>
              <div className="text-lg font-bold">{k.value} / {k.target}</div>
              <Progress value={k.pct} className="mt-1" />
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{k.pct}% · {k.remaining} left</span>
                <Badge className={
                  k.status === 'Target Achieved' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                  : k.status === 'On Track' ? 'bg-[#E5F7F0] text-[#0B3D2E] hover:bg-[#E5F7F0] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]'
                  : k.status === 'Behind Target' ? 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                  : 'bg-muted text-slate-600 hover:bg-muted'
                }>{k.status}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Salesperson Performance</CardTitle>
            <CardDescription>Rank by {sortKey === 'targetPct' ? 'target achievement' : sortKey === 'apps' ? 'applications' : sortKey === 'calls' ? 'calls' : 'disbursement amount'} ({period})</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name / ID" className="w-44" />
            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Departments</SelectItem>
                {Array.from(new Set(members.map(m => m.department).filter(Boolean))).map(d => <SelectItem key={d} value={d!}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sortKey} onValueChange={v => setSortKey(v as typeof sortKey)}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="disbursedAmount">Sort: Disbursement</SelectItem>
                <SelectItem value="apps">Sort: Applications</SelectItem>
                <SelectItem value="calls">Sort: Calls</SelectItem>
                <SelectItem value="targetPct">Sort: Target %</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>#</TableHead>
                <TableHead>Salesperson</TableHead>
                <TableHead>Leads</TableHead>
                <TableHead>Calls</TableHead>
                <TableHead>Qualified</TableHead>
                <TableHead>Docs</TableHead>
                <TableHead>Apps</TableHead>
                <TableHead>Sanctions</TableHead>
                <TableHead>Disbursed</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Commission</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranked.length === 0 ? (
                <TableRow><TableCell colSpan={13} className="py-8 text-center text-sm text-muted-foreground">No salesperson records yet. Create employee accounts from Employee Management.</TableCell></TableRow>
              ) : ranked.map((p, i) => (
                <TableRow key={p.member.id}>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>
                    <div className="font-medium">{p.member.name}</div>
                    <div className="text-xs text-muted-foreground">{p.member.employee_id || p.member.login_id} · {p.member.role}</div>
                  </TableCell>
                  <TableCell>{p.assignedLeads}</TableCell>
                  <TableCell>{p.calls}</TableCell>
                  <TableCell>{p.qualified}</TableCell>
                  <TableCell>{p.docs}</TableCell>
                  <TableCell>{p.apps}</TableCell>
                  <TableCell>{p.sanctioned}</TableCell>
                  <TableCell>{p.disbursed}</TableCell>
                  <TableCell>{inr(p.disbursedAmount)}</TableCell>
                  <TableCell>{inr(p.expectedCommission)}</TableCell>
                  <TableCell>
                    <div className="w-20"><Progress value={p.targetPct} /></div>
                    <span className="text-xs text-muted-foreground">{p.targetPct}%</span>
                  </TableCell>
                  <TableCell>
                    <Badge className={p.member.is_active ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100' : 'bg-muted text-slate-600 hover:bg-muted'}>
                      {p.member.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <BankVerificationCentre />

      <p className="text-xs text-muted-foreground">
        Individual employee profiles: open a row in
        <Link href="/employees" className="text-primary underline"> Employee Management</Link>.
      </p>
    </div>
  );
}

export default function ManagementPage() {
  return (
    <RequireAuth adminOnly>
      <ManagementDashboard />
    </RequireAuth>
  );
}
