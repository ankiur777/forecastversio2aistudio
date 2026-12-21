'use client';

import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Loader2, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type CommRecord = {
  id: string;
  disbursed_amount: number | null;
  commission_pct: number;
  expected_commission: number;
  approved_commission: number | null;
  paid_commission: number;
  status: 'Expected' | 'Approved' | 'Paid' | 'Cancelled';
  loan_applications?: { bank_name: string; product_name: string | null; leads?: { customer_name: string } | null } | null;
  team_members?: { name: string; login_id: string | null } | null;
};

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

function CommissionsInner() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'Super Admin';
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<CommRecord[]>([]);
  const [unlinkedCount, setUnlinkedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/commissions', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRecords(data.records || []);
        setUnlinkedCount((data.unlinked_disbursements || []).length);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  async function syncDisbursements() {
    setSyncing(true);
    try {
      const res = await apiFetch('/api/commissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_disbursements' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({ title: 'Synced disbursements', description: `${data.created || 0} new commission record(s) linked.` });
        load();
      }
    } finally {
      setSyncing(false);
    }
  }

  async function updateRecord(id: string, patch: Record<string, unknown>) {
    const res = await apiFetch('/api/commissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      toast({ title: 'Commission updated' });
      load();
    }
  }

  const totalExpected = records.reduce((s, r) => s + Number(r.expected_commission || 0), 0);
  const totalApproved = records.reduce((s, r) => s + Number(r.approved_commission || 0), 0);
  const totalPaid = records.reduce((s, r) => s + Number(r.paid_commission || 0), 0);
  const totalPending = Math.max(0, totalExpected - totalPaid);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Commission Tracking</h1>
          <p className="text-sm text-muted-foreground">Linked directly to actual disbursed loan applications.</p>
        </div>
        {isOwner ? (
          <Button onClick={syncDisbursements} disabled={syncing} className="bg-primary text-white hover:bg-primary/90">
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            Sync Disbursed Loans {unlinkedCount > 0 ? `(${unlinkedCount} new)` : ''}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Expected Commission</div><div className="text-xl font-bold">{inr(totalExpected)}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Approved Commission</div><div className="text-xl font-bold text-blue-700">{inr(totalApproved)}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Paid Commission</div><div className="text-xl font-bold text-emerald-700">{inr(totalPaid)}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Pending Commission</div><div className="text-xl font-bold text-amber-700">{inr(totalPending)}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><IndianRupee className="h-4 w-4 text-emerald-600" /> Commission Records</CardTitle>
          <CardDescription>{isOwner ? 'Update commission rates, approvals, and payouts.' : 'Your commissions from disbursed loans.'}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead>Customer / Bank</TableHead>
                  {isOwner ? <TableHead>Employee</TableHead> : null}
                  <TableHead>Disbursed</TableHead>
                  <TableHead>Rate %</TableHead>
                  <TableHead>Expected</TableHead>
                  <TableHead>Approved</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow><TableCell colSpan={isOwner ? 8 : 7} className="py-8 text-center text-sm text-muted-foreground">No commission records yet. Sync disbursed loans to calculate payouts.</TableCell></TableRow>
                ) : records.map(r => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.loan_applications?.leads?.customer_name || 'Customer'}</div>
                      <div className="text-xs text-muted-foreground">{r.loan_applications?.bank_name || ''} {r.loan_applications?.product_name ? `· ${r.loan_applications.product_name}` : ''}</div>
                    </TableCell>
                    {isOwner ? <TableCell className="text-sm">{r.team_members?.name || 'Unassigned'}</TableCell> : null}
                    <TableCell className="text-sm">{inr(Number(r.disbursed_amount || 0))}</TableCell>
                    <TableCell>
                      {isOwner ? (
                        <Input
                          type="number"
                          step="0.05"
                          defaultValue={r.commission_pct}
                          className="h-7 w-16 text-xs"
                          onBlur={e => {
                            const val = Number(e.target.value);
                            if (val !== r.commission_pct) updateRecord(r.id, { commission_pct: val });
                          }}
                        />
                      ) : `${r.commission_pct}%`}
                    </TableCell>
                    <TableCell className="text-sm">{inr(r.expected_commission)}</TableCell>
                    <TableCell>
                      {isOwner ? (
                        <Input
                          type="number"
                          defaultValue={r.approved_commission ?? ''}
                          className="h-7 w-24 text-xs"
                          onBlur={e => {
                            const v = e.target.value === '' ? null : Number(e.target.value);
                            if (v !== r.approved_commission) updateRecord(r.id, { approved_commission: v });
                          }}
                        />
                      ) : inr(Number(r.approved_commission || 0))}
                    </TableCell>
                    <TableCell>
                      {isOwner ? (
                        <Input
                          type="number"
                          defaultValue={r.paid_commission}
                          className="h-7 w-24 text-xs"
                          onBlur={e => {
                            const v = Number(e.target.value) || 0;
                            if (v !== r.paid_commission) updateRecord(r.id, { paid_commission: v });
                          }}
                        />
                      ) : inr(r.paid_commission)}
                    </TableCell>
                    <TableCell>
                      {isOwner ? (
                        <Select value={r.status} onValueChange={v => updateRecord(r.id, { status: v })}>
                          <SelectTrigger className="h-7 w-28 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Expected">Expected</SelectItem>
                            <SelectItem value="Approved">Approved</SelectItem>
                            <SelectItem value="Paid">Paid</SelectItem>
                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : <Badge variant="secondary">{r.status}</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CommissionsPage() {
  return (
    <RequireAuth>
      <CommissionsInner />
    </RequireAuth>
  );
}
