'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/lib/auth-context';
import type { AnalyticsResponse, ReportPermissions } from '@/lib/analytics-types';
import { inr, inrCompact, pctStr, type DrilldownFilter } from './format';
import { EmptyPermission, NoDataNote } from './overview-tabs';

type Props = {
  data: AnalyticsResponse;
  onRefresh: () => void;
  onDrilldown: (filter: DrilldownFilter) => void;
};

export function CacTab({ data, onRefresh }: Props) {
  const { apiFetch } = useAuth();
  const cac = data.cac;
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [source, setSource] = useState('Facebook Ads');
  const [expType, setExpType] = useState<'Advertising' | 'Marketing' | 'Telecalling' | 'Referral' | 'Other'>('Advertising');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  if (!cac) return <EmptyPermission label="Customer Acquisition Cost (CAC)" />;

  async function addExpense() {
    if (!amount || Number(amount) < 0) return toast.error('Enter a valid expense amount.');
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expense_month: month, lead_source: source, expense_type: expType, amount: Number(amount), notes }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save expense');
      toast.success('Marketing expense added.');
      setAmount('');
      setNotes('');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save expense');
    } finally {
      setBusy(false);
    }
  }

  async function deleteExpense(id: string) {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/analytics/expenses?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not delete expense');
      toast.success('Expense deleted.');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {[
          { label: 'Marketing Expenses', value: inr(cac.total_expenses) },
          { label: 'New Customers Acquired', value: String(cac.new_customers_acquired), sub: 'Disbursed only' },
          { label: 'Cost Per Lead', value: cac.cost_per_lead === null ? 'N/A' : inr(cac.cost_per_lead) },
          { label: 'Cost Per Qualified', value: cac.cost_per_qualified_lead === null ? 'N/A' : inr(cac.cost_per_qualified_lead) },
          { label: 'Customer Acquisition Cost', value: cac.cac === null ? 'N/A' : inr(cac.cac) },
          { label: 'Cost Per Disbursement', value: cac.cost_per_disbursement === null ? 'N/A' : inr(cac.cost_per_disbursement) },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">{k.label}</div>
              <div className="text-lg font-bold">{k.value}</div>
              {k.sub ? <div className="text-[10px] text-muted-foreground">{k.sub}</div> : null}
            </CardContent>
          </Card>
        ))}
      </div>

      {data.is_admin ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Add Monthly Marketing Expense</CardTitle>
            <CardDescription>Formula: CAC = Total Acquisition Expenses / Disbursed Unique Customers (leads are never counted as acquired customers)</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-6">
            <div><Label className="text-xs">Month</Label><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
            <div>
              <Label className="text-xs">Lead Source</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {data.filter_options.sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Expense Type</Label>
              <Select value={expType} onValueChange={(v) => setExpType(v as typeof expType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['Advertising', 'Marketing', 'Telecalling', 'Referral', 'Other'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Amount (₹)</Label><Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25000" /></div>
            <div><Label className="text-xs">Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Campaign name" /></div>
            <div className="flex items-end"><Button className="w-full" onClick={addExpense} disabled={busy}><Plus className="mr-1.5 h-4 w-4" /> Add</Button></div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle className="text-base">CAC by Lead Source</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Lead Source</TableHead>
                <TableHead className="text-right">Expense</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Qualified</TableHead>
                <TableHead className="text-right">Acquired Customers</TableHead>
                <TableHead className="text-right">CPL</TableHead>
                <TableHead className="text-right">CAC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cac.by_source.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">No expenses or leads recorded in this period.</TableCell></TableRow>
              ) : cac.by_source.map((r) => (
                <TableRow key={r.lead_source}>
                  <TableCell className="font-medium">{r.lead_source}</TableCell>
                  <TableCell className="text-right">{inr(r.expense)}</TableCell>
                  <TableCell className="text-right">{r.leads}</TableCell>
                  <TableCell className="text-right">{r.qualified}</TableCell>
                  <TableCell className="text-right">{r.acquired_customers}</TableCell>
                  <TableCell className="text-right">{r.cpl === null ? 'N/A' : inr(r.cpl)}</TableCell>
                  <TableCell className="text-right font-semibold">{r.cac === null ? 'N/A' : inr(r.cac)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {cac.expenses.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Recorded Expense Entries</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Month</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Notes</TableHead>
                  {data.is_admin ? <TableHead></TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cac.expenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs">{e.expense_month.slice(0, 7)}</TableCell>
                    <TableCell>{e.lead_source}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[11px]">{e.expense_type}</Badge></TableCell>
                    <TableCell className="text-right font-medium">{inr(e.amount)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{e.notes || '—'}</TableCell>
                    {data.is_admin ? (
                      <TableCell><Button size="icon" variant="ghost" onClick={() => deleteExpense(e.id)} disabled={busy} className="h-7 w-7 text-red-600"><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function BranchesTab({ data, onRefresh, onDrilldown }: Props) {
  const { apiFetch } = useAuth();
  const rows = data.branches;
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignBranchId, setAssignBranchId] = useState('');
  const [busy, setBusy] = useState(false);

  if (!rows) return <EmptyPermission label="Branch Performance" />;

  async function addBranch() {
    if (!name.trim() || !city.trim()) return toast.error('Branch name and city are required.');
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), code: code.trim(), city: city.trim(), state: stateVal.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not create branch');
      toast.success('Branch created.');
      setName(''); setCode(''); setCity(''); setStateVal('');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create branch');
    } finally {
      setBusy(false);
    }
  }

  async function assignEmployee() {
    if (!assignEmpId || !assignBranchId) return toast.error('Select an employee and a branch.');
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign_employee', team_member_id: assignEmpId, branch_id: assignBranchId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Assignment failed');
      toast.success('Employee assigned to branch.');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Assignment failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {data.is_admin ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Create Branch Location</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-4">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Branch Name" />
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. MUM-01)" />
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" />
              <Button onClick={addBranch} disabled={busy}><Plus className="mr-1 h-4 w-4" /> Create</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Assign Employee to Branch</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-3">
              <Select value={assignEmpId} onValueChange={setAssignEmpId}>
                <SelectTrigger><SelectValue placeholder="Employee" /></SelectTrigger>
                <SelectContent>
                  {data.filter_options.employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={assignBranchId} onValueChange={setAssignBranchId}>
                <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
                <SelectContent>
                  {data.filter_options.branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name} ({b.city})</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={assignEmployee} disabled={busy}>Assign</Button>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Branch Comparison Chart</CardTitle></CardHeader>
        <CardContent className="h-64">
          {rows.length === 0 ? <NoDataNote /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => inr(val)} />
                <Bar
                  dataKey="disbursement_amount"
                  name="Disbursed Amount"
                  fill="#0B3D2E"
                  radius={[4, 4, 0, 0]}
                  onClick={(e) => e?.name && onDrilldown({ title: `Branch: ${e.name}`, key: 'branch_name', value: e.name })}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Branch-Wise Performance</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Branch</TableHead>
                <TableHead>City</TableHead>
                <TableHead className="text-right">Staff</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead className="text-right">Conv %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="py-8 text-center text-sm text-muted-foreground">No branches created yet.</TableCell></TableRow>
              ) : rows.map((b) => (
                <TableRow
                  key={b.id}
                  className="cursor-pointer hover:bg-accent/50"
                  onClick={() => onDrilldown({ title: `Branch: ${b.name}`, key: 'branch_name', value: b.name })}
                >
                  <TableCell className="font-medium">{b.name} {b.code ? <span className="text-xs text-muted-foreground">({b.code})</span> : null}</TableCell>
                  <TableCell className="text-xs">{b.city}</TableCell>
                  <TableCell className="text-right">{b.employee_count}</TableCell>
                  <TableCell className="text-right">{b.total_leads}</TableCell>
                  <TableCell className="text-right">{b.applications}</TableCell>
                  <TableCell className="text-right">{b.sanctions}</TableCell>
                  <TableCell className="text-right">{b.disbursements}</TableCell>
                  <TableCell className="text-right font-semibold">{inr(b.disbursement_amount)}</TableCell>
                  <TableCell className="text-right">{inr(b.revenue)}</TableCell>
                  <TableCell className="text-right">{inr(b.commission)}</TableCell>
                  <TableCell className="text-right">{pctStr(b.conversion_rate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function SubDsasTab({ data, onRefresh }: Props) {
  const { apiFetch } = useAuth();
  const sub = data.sub_dsas;
  const [dsaName, setDsaName] = useState('');
  const [dsaContact, setDsaContact] = useState('');
  const [dsaCity, setDsaCity] = useState('');
  const [dsaMgr, setDsaMgr] = useState('');
  const [dsaPct, setDsaPct] = useState('0.5');

  const [txDsaId, setTxDsaId] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txApps, setTxApps] = useState('1');
  const [txSanc, setTxSanc] = useState('1');
  const [txDisb, setTxDisb] = useState('1');
  const [txAmt, setTxAmt] = useState('');
  const [txBankComm, setTxBankComm] = useState('');
  const [txPayable, setTxPayable] = useState('');
  const [txOtherExp, setTxOtherExp] = useState('0');
  const [busy, setBusy] = useState(false);

  if (!sub) return <EmptyPermission label="Sub-DSA Profitability" />;

  async function addDsa() {
    if (!dsaName.trim()) return toast.error('Sub-DSA name required.');
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/sub-dsas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'sub_dsa',
          name: dsaName.trim(),
          mobile: dsaContact.trim(),
          city: dsaCity.trim(),
          assigned_manager_id: dsaMgr || null,
          default_payout_pct: Number(dsaPct) || 0,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not add Sub-DSA');
      toast.success('Sub-DSA added.');
      setDsaName(''); setDsaContact(''); setDsaCity('');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  async function addTx() {
    if (!txDsaId) return toast.error('Select a Sub-DSA.');
    setBusy(true);
    try {
      const res = await apiFetch('/api/analytics/sub-dsas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'transaction',
          sub_dsa_id: txDsaId,
          transaction_date: txDate,
          applications_count: Number(txApps) || 0,
          sanctions_count: Number(txSanc) || 0,
          disbursements_count: Number(txDisb) || 0,
          disbursement_amount: Number(txAmt) || 0,
          bank_commission_received: Number(txBankComm) || 0,
          sub_dsa_commission_payable: Number(txPayable) || 0,
          other_expenses: Number(txOtherExp) || 0,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save entry');
      toast.success('Sub-DSA ledger entry saved.');
      setTxAmt(''); setTxBankComm(''); setTxPayable(''); setTxOtherExp('0');
      onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {[
          { label: 'Business Generated', value: inr(sub.total_business_generated) },
          { label: 'Bank Comm Received', value: inr(sub.total_commission_received), cls: 'text-[#16875D] dark:text-[#2DBF91]' },
          { label: 'Sub-DSA Payable', value: inr(sub.total_commission_payable), cls: 'text-amber-700' },
          { label: 'Other Expenses', value: inr(sub.total_expenses) },
          { label: 'Net Profit', value: inr(sub.net_profit), cls: sub.net_profit < 0 ? 'text-red-700' : 'text-[#16875D] dark:text-[#2DBF91]' },
          { label: 'Profit Margin', value: pctStr(sub.profit_margin_pct) },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-3">
              <div className="text-[11px] text-muted-foreground">{k.label}</div>
              <div className={`text-lg font-bold ${k.cls || ''}`}>{k.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {data.is_admin ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Register Sub-DSA Partner</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-3">
              <Input value={dsaName} onChange={(e) => setDsaName(e.target.value)} placeholder="Sub-DSA Name" />
              <Input value={dsaContact} onChange={(e) => setDsaContact(e.target.value)} placeholder="Mobile / Contact" />
              <Input value={dsaCity} onChange={(e) => setDsaCity(e.target.value)} placeholder="City" />
              <Select value={dsaMgr} onValueChange={setDsaMgr}>
                <SelectTrigger><SelectValue placeholder="Assigned Manager" /></SelectTrigger>
                <SelectContent>
                  {data.filter_options.employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="number" step="0.1" value={dsaPct} onChange={(e) => setDsaPct(e.target.value)} placeholder="Default Payout %" />
              <Button onClick={addDsa} disabled={busy}><Plus className="mr-1 h-4 w-4" /> Add Partner</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Record Sub-DSA Business Entry</CardTitle>
              <CardDescription>Net Profit = Bank Comm Received − Payable − Other Expenses</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-4">
              <Select value={txDsaId} onValueChange={setTxDsaId}>
                <SelectTrigger className="sm:col-span-2"><SelectValue placeholder="Select Sub-DSA" /></SelectTrigger>
                <SelectContent>
                  {sub.sub_dsas.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="sm:col-span-2" />
              <Input type="number" value={txApps} onChange={(e) => setTxApps(e.target.value)} placeholder="Apps" />
              <Input type="number" value={txSanc} onChange={(e) => setTxSanc(e.target.value)} placeholder="Sanctions" />
              <Input type="number" value={txDisb} onChange={(e) => setTxDisb(e.target.value)} placeholder="Disbursed" />
              <Input type="number" value={txAmt} onChange={(e) => setTxAmt(e.target.value)} placeholder="Loan Amt ₹" />
              <Input type="number" value={txBankComm} onChange={(e) => setTxBankComm(e.target.value)} placeholder="Bank Comm ₹" />
              <Input type="number" value={txPayable} onChange={(e) => setTxPayable(e.target.value)} placeholder="Payable ₹" />
              <Input type="number" value={txOtherExp} onChange={(e) => setTxOtherExp(e.target.value)} placeholder="Other Exp ₹" />
              <Button onClick={addTx} disabled={busy}>Record</Button>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Sub-DSA Profitability Comparison</CardTitle></CardHeader>
        <CardContent className="h-64">
          {sub.by_dsa.length === 0 ? <NoDataNote /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sub.by_dsa}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => inr(val)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="bank_commission_received" name="Bank Comm" fill="#0B3D2E" radius={[3, 3, 0, 0]} />
                <Bar dataKey="sub_dsa_commission_payable" name="Payable" fill="#D99A32" radius={[3, 3, 0, 0]} />
                <Bar dataKey="net_profit" name="Net Profit" fill="#2DBF91" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Sub-DSA Ledger Summary</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Sub-DSA</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Bank Comm</TableHead>
                <TableHead className="text-right">Payable</TableHead>
                <TableHead className="text-right">Expenses</TableHead>
                <TableHead className="text-right">Net Profit</TableHead>
                <TableHead className="text-right">Margin</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sub.by_dsa.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="py-8 text-center text-sm text-muted-foreground">No Sub-DSA records yet.</TableCell></TableRow>
              ) : sub.by_dsa.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.name} {d.city ? <span className="text-xs text-muted-foreground">({d.city})</span> : null}</TableCell>
                  <TableCell className="text-xs">{d.manager_name}</TableCell>
                  <TableCell className="text-right">{d.applications}</TableCell>
                  <TableCell className="text-right">{d.sanctions}</TableCell>
                  <TableCell className="text-right">{d.disbursements}</TableCell>
                  <TableCell className="text-right">{inr(d.disbursement_amount)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-[#16875D] dark:text-[#2DBF91]">{inr(d.bank_commission_received)}</TableCell>
                  <TableCell className="text-right text-amber-700">{inr(d.sub_dsa_commission_payable)}</TableCell>
                  <TableCell className="text-right">{inr(d.other_expenses)}</TableCell>
                  <TableCell className={`text-right font-semibold ${d.net_profit < 0 ? 'text-red-600' : 'text-[#16875D] dark:text-[#2DBF91]'}`}>{inr(d.net_profit)}</TableCell>
                  <TableCell className="text-right">{pctStr(d.profit_margin_pct)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

const PERM_KEYS: { key: keyof ReportPermissions; label: string }[] = [
  { key: 'can_view_overview', label: 'Overview' },
  { key: 'can_view_lead_sources', label: 'Sources' },
  { key: 'can_view_products', label: 'Products' },
  { key: 'can_view_banks', label: 'Banks' },
  { key: 'can_view_employees', label: 'Employees' },
  { key: 'can_view_monthly', label: 'Monthly' },
  { key: 'can_view_pending', label: 'Pending' },
  { key: 'can_view_rejections', label: 'Rejects' },
  { key: 'can_view_commissions', label: 'Comm.' },
  { key: 'can_view_cac', label: 'CAC' },
  { key: 'can_view_funnel', label: 'Funnel' },
  { key: 'can_view_branches', label: 'Branches' },
  { key: 'can_view_sub_dsas', label: 'Sub-DSA' },
  { key: 'can_export', label: 'Export' },
];

export function PermissionsTab() {
  const { apiFetch } = useAuth();
  const [accounts, setAccounts] = useState<{ user_id: string; login_id: string; name: string; role: string }[]>([]);
  const [permsByUser, setPermsByUser] = useState<Map<string, ReportPermissions>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/analytics/permissions', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Run the analytics SQL migration to manage per-user report permissions.');
        return;
      }
      setError(null);
      setAccounts(json.accounts || []);
      const map = new Map<string, ReportPermissions>();
      for (const p of json.permissions || []) {
        map.set(p.user_id, p);
      }
      setPermsByUser(map);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  async function toggle(userId: string, key: keyof ReportPermissions, val: boolean) {
    const existing: ReportPermissions = permsByUser.get(userId) || {
      can_view_overview: true,
      can_view_lead_sources: false,
      can_view_products: true,
      can_view_banks: true,
      can_view_employees: false,
      can_view_monthly: false,
      can_view_pending: true,
      can_view_rejections: true,
      can_view_commissions: false,
      can_view_cac: false,
      can_view_funnel: true,
      can_view_branches: false,
      can_view_sub_dsas: false,
      can_export: false,
    };
    const next = { ...existing, [key]: val };
    const nextMap = new Map(permsByUser);
    nextMap.set(userId, next);
    setPermsByUser(nextMap);

    const res = await apiFetch('/api/analytics/permissions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, ...next }),
    });
    if (!res.ok) {
      toast.error('Failed to save permission');
      load();
    } else {
      toast.success('Report permission updated.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" /> Report Access Permissions
        </CardTitle>
        <CardDescription>Main Admin always has full access. Authorize individual reports and exports for managers or staff below.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading accounts...</div>
        ) : error ? (
          <div className="py-6 text-center text-sm text-amber-800">{error}</div>
        ) : accounts.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">No employee accounts created yet.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="min-w-[160px]">User</TableHead>
                {PERM_KEYS.map((k) => (
                  <TableHead key={k.key} className="text-center text-[11px]">{k.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((acc) => {
                const p = permsByUser.get(acc.user_id);
                return (
                  <TableRow key={acc.user_id}>
                    <TableCell>
                      <div className="text-xs font-medium">{acc.name}</div>
                      <div className="text-[11px] text-muted-foreground">{acc.login_id} · {acc.role}</div>
                    </TableCell>
                    {PERM_KEYS.map((k) => {
                      const checked = p ? Boolean(p[k.key]) : ['can_view_overview', 'can_view_products', 'can_view_banks', 'can_view_pending', 'can_view_rejections', 'can_view_funnel'].includes(k.key);
                      return (
                        <TableCell key={k.key} className="text-center">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) => toggle(acc.user_id, k.key, Boolean(v))}
                          />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
