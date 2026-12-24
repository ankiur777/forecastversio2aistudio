'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Save, Target } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type TargetRow = {
  member: { id: string; name: string; employee_id: string | null; login_id: string | null; monthly_target_amount: number };
  targets: {
    calls_target: number;
    connected_calls_target: number;
    qualified_leads_target: number;
    documents_target: number;
    applications_target: number;
  };
  actuals: {
    calls: number;
    connected: number;
    qualified: number;
    documents: number;
    applications: number;
  };
};

function TargetsInner() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'Super Admin';
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<TargetRow[]>([]);
  const [date, setDate] = useState('');
  const [drafts, setDrafts] = useState<Record<string, TargetRow['targets'] & { monthly_target_amount: number }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/targets', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDate(data.date || '');
        const list = (data.rows || []) as TargetRow[];
        setRows(list);
        const init: Record<string, TargetRow['targets'] & { monthly_target_amount: number }> = {};
        for (const r of list) {
          init[r.member.id] = {
            ...r.targets,
            monthly_target_amount: Number(r.member.monthly_target_amount || 0),
          };
        }
        setDrafts(init);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  async function saveRow(memberId: string) {
    const d = drafts[memberId];
    if (!d) return;
    setSavingId(memberId);
    try {
      const res = await apiFetch('/api/targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team_member_id: memberId, ...d }),
      });
      if (res.ok) {
        toast({ title: 'Targets saved' });
        load();
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ title: 'Save failed', description: data?.error || 'Error', variant: 'destructive' });
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Daily Sales Targets</h1>
        <p className="text-sm text-muted-foreground">
          Default daily KPIs: 50 New Calls · 25 Connected · 10 Qualified Leads · 5 Documents · 3 Applications. Live achievements pulled from CRM records ({date}).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Target className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Employee Daily KPIs</CardTitle>
          <CardDescription>{isOwner ? 'Customize daily and monthly targets for each employee.' : 'Your daily targets and live achievement.'}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Employee</TableHead>
                  <TableHead>New Calls</TableHead>
                  <TableHead>Connected</TableHead>
                  <TableHead>Qualified</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Applications</TableHead>
                  <TableHead>Monthly Target (₹)</TableHead>
                  {isOwner ? <TableHead>Save</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow><TableCell colSpan={isOwner ? 8 : 7} className="py-8 text-center text-sm text-muted-foreground">No employee records yet.</TableCell></TableRow>
                ) : rows.map(r => {
                  const d = drafts[r.member.id] || { ...r.targets, monthly_target_amount: r.member.monthly_target_amount };
                  const cell = (key: keyof TargetRow['targets'], actual: number) => (
                    <div className="space-y-1">
                      {isOwner ? (
                        <Input
                          type="number"
                          className="h-7 w-20 text-xs"
                          value={d[key]}
                          onChange={e => setDrafts(prev => ({ ...prev, [r.member.id]: { ...d, [key]: Number(e.target.value) || 0 } }))}
                        />
                      ) : (
                        <div className="text-xs font-semibold">{d[key]}</div>
                      )}
                      <div className="text-[11px] text-muted-foreground">{actual} / {d[key]}</div>
                      <Progress value={d[key] > 0 ? Math.min(100, Math.round((actual / d[key]) * 100)) : 0} className="h-1.5 w-20" />
                    </div>
                  );
                  return (
                    <TableRow key={r.member.id}>
                      <TableCell>
                        <div className="font-medium">{r.member.name}</div>
                        <div className="font-mono text-xs text-primary">{r.member.login_id || ''}</div>
                      </TableCell>
                      <TableCell>{cell('calls_target', r.actuals.calls)}</TableCell>
                      <TableCell>{cell('connected_calls_target', r.actuals.connected)}</TableCell>
                      <TableCell>{cell('qualified_leads_target', r.actuals.qualified)}</TableCell>
                      <TableCell>{cell('documents_target', r.actuals.documents)}</TableCell>
                      <TableCell>{cell('applications_target', r.actuals.applications)}</TableCell>
                      <TableCell>
                        {isOwner ? (
                          <Input
                            type="number"
                            className="h-7 w-28 text-xs"
                            value={d.monthly_target_amount}
                            onChange={e => setDrafts(prev => ({ ...prev, [r.member.id]: { ...d, monthly_target_amount: Number(e.target.value) || 0 } }))}
                          />
                        ) : (
                          <span className="text-sm">₹{Number(d.monthly_target_amount || 0).toLocaleString('en-IN')}</span>
                        )}
                      </TableCell>
                      {isOwner ? (
                        <TableCell>
                          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={savingId === r.member.id} onClick={() => saveRow(r.member.id)}>
                            <Save className="mr-1 h-3 w-3" /> Save
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function TargetsPage() {
  return (
    <RequireAuth>
      <TargetsInner />
    </RequireAuth>
  );
}
