'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Edit3, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import type { AnalyticsResponse, CommissionReconRow, CommissionReconStatus } from '@/lib/analytics-types';
import { CHART_COLORS, inr, pctStr, type DrilldownFilter } from './format';
import { EmptyPermission, NoDataNote } from './overview-tabs';

type Props = {
  data: AnalyticsResponse;
  onRefresh: () => void;
  onDrilldown: (filter: DrilldownFilter) => void;
};

const RECON_STATUSES: CommissionReconStatus[] = [
  'Expected',
  'Submitted to Bank',
  'Approved',
  'Received',
  'Paid',
  'Disputed',
  'Cancelled',
];

export function PendingTab({ data }: Props) {
  const rows = data.pending;
  const [agingFilter, setAgingFilter] = useState<'all' | 'warning' | 'critical'>('all');
  if (!rows) return <EmptyPermission label="Pending Applications" />;

  const filtered = rows.filter((r) => {
    if (agingFilter === 'warning') return r.pending_days >= 7;
    if (agingFilter === 'critical') return r.pending_days >= 15;
    return true;
  });
  const criticalCount = rows.filter((r) => r.severity === 'critical').length;
  const warningCount = rows.filter((r) => r.severity === 'warning').length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Pending</div><div className="text-2xl font-bold">{rows.length}</div></CardContent></Card>
        <Card className="border-amber-200 bg-amber-50"><CardContent className="p-4"><div className="text-xs text-amber-800">Pending 7–14 Days</div><div className="text-2xl font-bold text-amber-900">{warningCount}</div></CardContent></Card>
        <Card className="border-red-200 bg-red-50"><CardContent className="p-4"><div className="text-xs text-red-800">Pending 15+ Days (Delayed)</div><div className="text-2xl font-bold text-red-900">{criticalCount}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Pending Application Aging Report</CardTitle>
            <CardDescription>Applications that have not yet reached final disbursement</CardDescription>
          </div>
          <Select value={agingFilter} onValueChange={(v) => setAgingFilter(v as typeof agingFilter)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Pending</SelectItem>
              <SelectItem value="warning">7+ Days Pending</SelectItem>
              <SelectItem value="critical">15+ Days (Delayed)</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Customer</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>App Date</TableHead>
                <TableHead>Salesperson</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Pending Since</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead>Next Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={10} className="py-8 text-center text-sm text-muted-foreground">No pending applications match this filter.</TableCell></TableRow>
              ) : filtered.map((p) => (
                <TableRow
                  key={p.id}
                  className={
                    p.severity === 'critical'
                      ? 'bg-red-50/70'
                      : p.severity === 'warning'
                      ? 'bg-amber-50/60'
                      : ''
                  }
                >
                  <TableCell className="font-medium">{p.customer_name}</TableCell>
                  <TableCell className="text-xs">{p.loan_category}</TableCell>
                  <TableCell>{p.bank_name}</TableCell>
                  <TableCell className="text-right">{inr(p.application_amount)}</TableCell>
                  <TableCell className="text-xs">{p.application_date}</TableCell>
                  <TableCell className="text-xs">{p.assigned_salesperson}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[11px]">{p.current_status}</Badge></TableCell>
                  <TableCell className="text-right">
                    <Badge
                      className={
                        p.severity === 'critical'
                          ? 'bg-red-100 text-red-800 hover:bg-red-100'
                          : p.severity === 'warning'
                          ? 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                          : 'bg-muted text-slate-700 hover:bg-muted'
                      }
                    >
                      {p.severity === 'critical' ? <AlertTriangle className="mr-1 h-3 w-3" /> : null}
                      {p.pending_days}d
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.last_updated_date}</TableCell>
                  <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">{p.next_action}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function RejectionsTab({ data, onRefresh, onDrilldown }: Props) {
  const { apiFetch } = useAuth();
  const rej = data.rejections;
  const [manageOpen, setManageOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCat, setNewCat] = useState('General');
  const [busy, setBusy] = useState(false);

  if (!rej) return <EmptyPermission label="Rejection Analysis" />;

  async function addReason() {
    if (!newLabel.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/rejection-reasons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: newLabel.trim(), category: newCat }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not add reason');
      toast.success('Rejection reason added.');
      setNewLabel('');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to add reason');
    } finally {
      setBusy(false);
    }
  }

  async function deleteReason(id: string) {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/analytics/rejection-reasons?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not delete reason');
      toast.success('Rejection reason removed.');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to remove reason');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Total Rejections: <span className="text-red-700">{rej.total_rejections}</span>
          </h3>
          <p className="text-xs text-muted-foreground">Uses actual recorded bank feedback only. Blank entries show as &ldquo;Not Recorded&rdquo;.</p>
        </div>
        {data.is_admin ? (
          <Button size="sm" variant="outline" onClick={() => setManageOpen(true)}>
            <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Manage Rejection Reasons
          </Button>
        ) : null}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Most Common Rejection Reasons</CardTitle></CardHeader>
          <CardContent className="h-72">
            {rej.by_reason.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={rej.by_reason} dataKey="count" nameKey="reason" cx="50%" cy="50%" outerRadius={90} label={(e) => `${e.reason} (${e.pct}%)`}>
                    {rej.by_reason.map((_, idx) => <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Bank-Wise Rejections</CardTitle>
            <CardDescription>Click a bank bar to inspect records</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {rej.by_bank.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rej.by_bank}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis dataKey="bank_name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Rejections"
                    fill="#D95353"
                    radius={[4, 4, 0, 0]}
                    onClick={(e) => e?.bank_name && onDrilldown({ title: `Bank: ${e.bank_name}`, key: 'bank_name', value: e.bank_name })}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <BreakdownCard title="By Reason" rows={rej.by_reason.map((r) => ({ label: r.reason, count: r.count, pct: r.pct }))} />
        <BreakdownCard title="By Loan Category" rows={rej.by_category.map((r) => ({ label: r.category, count: r.count, pct: r.pct }))} />
        <BreakdownCard title="By Employee" rows={rej.by_employee.map((r) => ({ label: r.employee_name, count: r.count, pct: r.pct }))} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Rejected Applications Log</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Recorded Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rej.records.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">No rejections in the selected period.</TableCell></TableRow>
              ) : rej.records.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs">{r.rejected_date}</TableCell>
                  <TableCell className="font-medium">{r.customer_name}</TableCell>
                  <TableCell>{r.bank_name}</TableCell>
                  <TableCell className="text-xs">{r.loan_category}</TableCell>
                  <TableCell className="text-xs">{r.employee_name}</TableCell>
                  <TableCell>
                    <Badge variant={r.reason === 'Not Recorded' ? 'outline' : 'secondary'} className="text-[11px]">
                      {r.reason}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage Rejection Reasons</DialogTitle>
            <DialogDescription>Add or remove standard bank rejection reasons used across Vidhata Finance.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="e.g. Unverified Address" />
            <Select value={newCat} onValueChange={setNewCat}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['Credit', 'Income', 'Obligations', 'Profile', 'Business', 'Collateral', 'Documents', 'Policy', 'General'].map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" onClick={addReason} disabled={busy}><Plus className="h-4 w-4" /></Button>
          </div>
          <div className="max-h-64 space-y-1.5 overflow-y-auto pt-2">
            {data.filter_options.rejection_reasons.length === 0 ? (
              <p className="text-xs text-muted-foreground">Run the analytics SQL migration to store custom rejection reasons.</p>
            ) : data.filter_options.rejection_reasons.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-md border px-3 py-1.5 text-sm">
                <div>
                  <span className="font-medium">{r.label}</span>
                  <span className="ml-2 text-xs text-muted-foreground">({r.category})</span>
                </div>
                <Button size="icon" variant="ghost" onClick={() => deleteReason(r.id)} disabled={busy} className="h-7 w-7 text-red-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BreakdownCard({ title, rows }: { title: string; rows: { label: string; count: number; pct: number }[] }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 ? <div className="text-xs text-muted-foreground">No records</div> : rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between text-xs">
            <span className="truncate font-medium text-foreground">{r.label}</span>
            <span className="shrink-0 text-muted-foreground">{r.count} ({pctStr(r.pct)})</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function CommissionsTab({ data, onRefresh }: Props) {
  const { apiFetch } = useAuth();
  const comm = data.commissions;
  const [editing, setEditing] = useState<CommissionReconRow | null>(null);
  const [saving, setSaving] = useState(false);

  if (!comm) return <EmptyPermission label="Commission Reconciliation" />;

  async function saveRecon() {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/analytics/commissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          status: editing.status,
          commission_pct: editing.commission_pct,
          approved_commission: editing.approved_commission,
          received_commission: editing.received_commission,
          bank_payout_amount: editing.bank_payout_amount,
          paid_commission: editing.paid_commission,
          disputed_amount: editing.disputed_amount,
          payment_date: editing.payment_date || null,
          bank_received_date: editing.bank_received_date || null,
          bank_reference: editing.bank_reference || null,
          reconciliation_notes: editing.reconciliation_notes || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not update commission');
      toast.success('Commission record reconciled.');
      setEditing(null);
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {[
          { label: 'Expected', val: inr(comm.expected_total), cls: '' },
          { label: 'Approved', val: inr(comm.approved_total), cls: '' },
          { label: 'Received', val: inr(comm.received_total), cls: 'text-[#16875D] dark:text-[#2DBF91]' },
          { label: 'Paid Out', val: inr(comm.paid_total), cls: 'text-[#16875D] dark:text-[#2DBF91]' },
          { label: 'Pending', val: inr(comm.pending_total), cls: 'text-amber-700' },
          {
            label: 'Bank Variance',
            val: `${comm.variance_total >= 0 ? '+' : ''}${inr(comm.variance_total)}`,
            cls: comm.variance_total < 0 ? 'text-red-700' : 'text-[#16875D] dark:text-[#2DBF91]',
          },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">{k.label}</div>
              <div className={`text-lg font-bold ${k.cls}`}>{k.val}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Commission Reconciliation Ledger</CardTitle>
          <CardDescription>Expected vs bank payout variance report and status tracking</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Employee</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Expected</TableHead>
                <TableHead className="text-right">Approved</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Variance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Pay Date</TableHead>
                {data.is_admin ? <TableHead></TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {comm.records.length === 0 ? (
                <TableRow><TableCell colSpan={15} className="py-8 text-center text-sm text-muted-foreground">No commission records in this period.</TableCell></TableRow>
              ) : comm.records.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs font-medium">{r.employee_name}</TableCell>
                  <TableCell className="text-xs">{r.customer_name}</TableCell>
                  <TableCell className="text-xs">{r.bank_name}</TableCell>
                  <TableCell className="text-xs">{r.loan_category}</TableCell>
                  <TableCell className="text-right text-xs">{inr(r.disbursed_amount)}</TableCell>
                  <TableCell className="text-right text-xs">{r.commission_pct}%</TableCell>
                  <TableCell className="text-right text-xs">{inr(r.expected_commission)}</TableCell>
                  <TableCell className="text-right text-xs">{inr(r.approved_commission)}</TableCell>
                  <TableCell className="text-right text-xs text-[#16875D] dark:text-[#2DBF91]">{inr(r.received_commission)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-[#16875D] dark:text-[#2DBF91]">{inr(r.paid_commission)}</TableCell>
                  <TableCell className="text-right text-xs text-amber-700">{inr(r.pending_commission)}</TableCell>
                  <TableCell className={`text-right text-xs font-medium ${r.variance < 0 ? 'text-red-600' : 'text-[#16875D] dark:text-[#2DBF91]'}`}>
                    {r.variance >= 0 ? '+' : ''}{inr(r.variance)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        r.status === 'Paid' || r.status === 'Received'
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                          : r.status === 'Disputed'
                          ? 'bg-red-100 text-red-800 hover:bg-red-100'
                          : r.status === 'Approved'
                          ? 'bg-[#E5F7F0] text-[#0B3D2E] hover:bg-[#E5F7F0] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]'
                          : 'bg-muted text-slate-700 hover:bg-muted'
                      }
                    >
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.payment_date || '—'}</TableCell>
                  {data.is_admin ? (
                    <TableCell>
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ ...r })}>
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={Boolean(editing)} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Reconcile Commission</DialogTitle>
            <DialogDescription>{editing?.customer_name} · {editing?.bank_name} ({inr(editing?.disbursed_amount || 0)})</DialogDescription>
          </DialogHeader>
          {editing ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <Label>Status</Label>
                <Select value={editing.status} onValueChange={(v) => setEditing({ ...editing, status: v as CommissionReconStatus })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RECON_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Commission Rate %</Label>
                <Input type="number" step="0.05" value={editing.commission_pct} onChange={(e) => setEditing({ ...editing, commission_pct: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Approved Commission</Label>
                <Input type="number" value={editing.approved_commission} onChange={(e) => setEditing({ ...editing, approved_commission: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Bank Payout Received</Label>
                <Input type="number" value={editing.received_commission} onChange={(e) => setEditing({ ...editing, received_commission: Number(e.target.value), bank_payout_amount: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Paid to Employee</Label>
                <Input type="number" value={editing.paid_commission} onChange={(e) => setEditing({ ...editing, paid_commission: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Disputed Amount</Label>
                <Input type="number" value={editing.disputed_amount} onChange={(e) => setEditing({ ...editing, disputed_amount: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Payment Date</Label>
                <Input type="date" value={editing.payment_date || ''} onChange={(e) => setEditing({ ...editing, payment_date: e.target.value })} />
              </div>
              <div>
                <Label>Bank Reference</Label>
                <Input value={editing.bank_reference || ''} onChange={(e) => setEditing({ ...editing, bank_reference: e.target.value })} placeholder="UTR / Ref No" />
              </div>
              <div>
                <Label>Notes</Label>
                <Input value={editing.reconciliation_notes || ''} onChange={(e) => setEditing({ ...editing, reconciliation_notes: e.target.value })} placeholder="Variance reason..." />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveRecon} disabled={saving}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" /> Save Reconciliation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
