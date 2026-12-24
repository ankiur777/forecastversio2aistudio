'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Clock, FileSearch, Loader2, LogIn, LogOut, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';
import { CallAnalyticsCard } from '@/components/calls/log-call-dialog';

type DashboardData = {
  date: string;
  metrics: {
    assigned_leads: number;
    calls_made: number;
    calls_today: number;
    connected_calls: number;
    connected_today: number;
    followups_due: number;
    qualified_leads: number;
    documents_collected: number;
    documents_today: number;
    applications_submitted: number;
    applications_today: number;
    sanctions_received: number;
    disbursements: number;
    disbursed_amount: number;
    monthly_target: number;
    monthly_achievement_pct: number;
    expected_commission: number;
    paid_commission: number;
  };
  targets: {
    calls_target: number;
    connected_calls_target: number;
    qualified_leads_target: number;
    documents_target: number;
    applications_target: number;
  };
  attendance_today: { check_in_at: string | null; check_out_at: string | null; working_hours: number | null; status: string } | null;
  recent_leads: Array<{ id: string; customer_name: string; mobile: string; loan_category: string; required_loan_amount: number; status: string; priority: string }>;
  pending_tasks: Array<{ id: string; title: string; due_date: string | null; priority: string; status: string }>;
};

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

function EmployeeDashboardInner() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [punching, setPunching] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/employee/dashboard', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json) setData(json);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  async function punch(action: 'check_in' | 'check_out') {
    setPunching(true);
    try {
      const res = await apiFetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Attendance failed', description: json?.error || 'Error', variant: 'destructive' });
      } else {
        toast({ title: action === 'check_in' ? 'Checked in for today' : 'Checked out' });
        load();
      }
    } finally {
      setPunching(false);
    }
  }

  if (loading) {
    return <div className="py-24 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  const m = data?.metrics;
  const t = data?.targets;
  const att = data?.attendance_today;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#0B3D2E] p-6 text-white shadow-[0_8px_24px_-12px_rgba(11,61,46,0.35)]">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#2DBF91]">Employee Dashboard</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{user?.name}</h1>
          <p className="mt-0.5 text-sm text-white/75">
            <span className="font-mono text-xs">{user?.login_id}</span> · {user?.designation || user?.role}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={punching || Boolean(att?.check_in_at)} onClick={() => punch('check_in')} className="bg-[#2DBF91] text-[#06241B] hover:bg-[#25AD82]">
            <LogIn className="mr-2 h-4 w-4" /> {att?.check_in_at ? 'Checked In' : 'Check In'}
          </Button>
          <Button disabled={punching || !att?.check_in_at || Boolean(att?.check_out_at)} variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => punch('check_out')}>
            <LogOut className="mr-2 h-4 w-4" /> {att?.check_out_at ? 'Checked Out' : 'Check Out'}
          </Button>
          <Button asChild variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white">
            <Link href="/forecast"><FileSearch className="mr-2 h-4 w-4" /> New Forecast</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        {[
          { label: 'Assigned Leads', value: m?.assigned_leads ?? 0 },
          { label: 'Calls Made', value: m?.calls_made ?? 0, sub: `${m?.calls_today ?? 0} today` },
          { label: 'Connected Calls', value: m?.connected_calls ?? 0, sub: `${m?.connected_today ?? 0} today` },
          { label: 'Follow-ups Due', value: m?.followups_due ?? 0 },
          { label: 'Qualified Leads', value: m?.qualified_leads ?? 0 },
          { label: 'Docs Collected', value: m?.documents_collected ?? 0 },
          { label: 'Applications', value: m?.applications_submitted ?? 0 },
          { label: 'Sanctions', value: m?.sanctions_received ?? 0 },
          { label: 'Disbursements', value: m?.disbursements ?? 0, sub: inr(m?.disbursed_amount ?? 0) },
          { label: 'Monthly Target', value: `${m?.monthly_achievement_pct ?? 0}%`, sub: inr(m?.monthly_target ?? 0) },
          { label: 'Expected Comm.', value: inr(m?.expected_commission ?? 0) },
          { label: 'Paid Comm.', value: inr(m?.paid_commission ?? 0) },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="px-4 py-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">{kpi.label}</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">{kpi.value}</div>
              {kpi.sub ? <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">{kpi.sub}</div> : null}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Today&apos;s Daily KPI Progress</CardTitle>
          <CardDescription>Computed automatically from your CRM activity</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'New Calls', val: m?.calls_today ?? 0, target: t?.calls_target ?? 50 },
            { label: 'Connected Calls', val: m?.connected_today ?? 0, target: t?.connected_calls_target ?? 25 },
            { label: 'Qualified Leads', val: m?.qualified_leads ?? 0, target: t?.qualified_leads_target ?? 10 },
            { label: 'Documents Collected', val: m?.documents_today ?? 0, target: t?.documents_target ?? 5 },
            { label: 'Applications', val: m?.applications_today ?? 0, target: t?.applications_target ?? 3 },
          ].map((k) => {
            const pct = k.target > 0 ? Math.min(100, Math.round((k.val / k.target) * 100)) : 0;
            return (
              <div key={k.label} className="rounded-lg border border-border bg-background p-3.5">
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">{k.val} / {k.target}</div>
                <Progress value={pct} className="mt-2 h-1.5" />
                <div className="mt-1.5 text-[11px] tabular-nums text-muted-foreground">{pct}% achieved</div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <CallAnalyticsCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-4">
            <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> My Assigned Leads</CardTitle>
            <Button asChild size="sm" variant="outline"><Link href="/crm/leads">View All</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.recent_leads || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No leads assigned to you yet.</p>
            ) : (data?.recent_leads || []).map((l) => (
              <Link key={l.id} href={`/crm/leads/${l.id}`} className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm transition-colors hover:border-[#2DBF91]/40 hover:bg-accent/50">
                <div>
                  <div className="font-medium text-foreground">{l.customer_name}</div>
                  <div className="text-xs tabular-nums text-muted-foreground">{l.loan_category} · {inr(l.required_loan_amount)}</div>
                </div>
                <Badge variant="secondary">{l.status}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-4">
            <CardTitle className="flex items-center gap-2 text-base"><CheckSquare className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> My Pending Tasks</CardTitle>
            <Button asChild size="sm" variant="outline"><Link href="/tasks">Manage</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.pending_tasks || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">All caught up — no pending tasks.</p>
            ) : (data?.pending_tasks || []).map((task) => (
              <div key={task.id} className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm">
                <div>
                  <div className="font-medium text-foreground">{task.title}</div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" /> {task.due_date || 'No due date'}
                  </div>
                </div>
                <Badge variant="outline">{task.priority}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function EmployeeDashboardPage() {
  return (
    <RequireAuth>
      <EmployeeDashboardInner />
    </RequireAuth>
  );
}
