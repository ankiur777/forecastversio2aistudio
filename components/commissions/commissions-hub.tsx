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
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';
import { AGREEMENT_LOAN_CATEGORIES, COMMISSION_PIPELINE_STATUSES } from '@/lib/commission-math';

type CommRecord = {
  id: string;
  loan_application_id: string;
  partner_name?: string | null;
  loan_category?: string | null;
  disbursed_amount: number | null;
  commission_pct: number;
  expected_commission: number;
  claimed_commission?: number;
  approved_commission: number | null;
  received_commission?: number;
  paid_commission: number;
  tds_deducted?: number;
  other_deductions?: number;
  net_commission?: number;
  incentive_amount?: number;
  employee_commission_payable?: number;
  employee_commission_paid?: number;
  bank_reference?: string | null;
  status: string;
  loan_applications?: {
    bank_name: string;
    product_name: string | null;
    leads?: { customer_name: string; loan_category?: string } | Array<{ customer_name: string; loan_category?: string }> | null;
  } | null;
  team_members?: { id: string; name: string; employee_id?: string | null } | null;
};

type Agreement = {
  id: string;
  partner_name: string;
  loan_category: string;
  commission_type: 'percentage' | 'fixed' | 'slab';
  commission_rate: number;
  fixed_amount: number;
  tds_pct: number;
  other_deduction_pct: number;
  effective_from: string | null;
  valid_until: string | null;
  payout_conditions: string | null;
  remarks: string | null;
  is_active: boolean;
};

type EmpRule = {
  id: string;
  rule_scope: 'employee' | 'role' | 'sub_dsa';
  team_member_id: string | null;
  role_name: string | null;
  loan_category: string;
  share_pct: number;
  incentive_flat: number;
  is_active: boolean;
  notes: string | null;
};

type ReconRow = {
  id: string;
  batch_id: string;
  partner_name: string;
  application_ref: string | null;
  customer_name: string | null;
  expected_amount: number;
  claimed_amount: number;
  approved_amount: number;
  received_amount: number;
  tds_amount: number;
  difference_amount: number;
  transaction_ref: string | null;
  match_status: 'matched' | 'mismatched' | 'unmatched' | 'duplicate';
  review_status: string;
  commission_record_id: string | null;
};

const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

const REPORT_CARDS = [
  { key: 'bank', title: 'Bank / Lender-wise Report', desc: 'Expected, approved, received, TDS, and outstanding per lender.' },
  { key: 'urban_money', title: 'Urban Money Report', desc: 'Filtered commission tracking and UTR status for Urban Money cases.' },
  { key: 'employee', title: 'Employee Payout Report', desc: 'Incentives, payable share, and paid payouts per employee.' },
  { key: 'sub_dsa', title: 'Sub-DSA Commission Report', desc: 'Sub-DSA sourced disbursements and payout balances.' },
  { key: 'monthly', title: 'Monthly Commission Report', desc: 'Month-over-month expected vs received revenue trend.' },
  { key: 'outstanding', title: 'Outstanding Commission Report', desc: 'Disbursed cases awaiting partner payout confirmation.' },
  { key: 'reconciliation', title: 'Reconciliation Audit Report', desc: 'Matched, mismatched, unmatched, and duplicate statement rows.' },
];

export function CommissionsHub() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'Super Admin';

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [records, setRecords] = useState<CommRecord[]>([]);
  const [unlinkedCount, setUnlinkedCount] = useState(0);
  const [summary, setSummary] = useState({
    total_expected: 0,
    total_approved: 0,
    total_received: 0,
    total_pending: 0,
    total_tds: 0,
    total_disputed: 0,
    total_employee_payable: 0,
    total_employee_paid: 0,
    disbursed_volume: 0,
  });
  const [lenderBreakdown, setLenderBreakdown] = useState<Array<{ lender: string; cases: number; expected: number; received: number; pending: number }>>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<Array<{ month: string; expected: number; received: number; cases: number }>>([]);

  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [empRules, setEmpRules] = useState<EmpRule[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string; role?: string }>>([]);
  const [reconRows, setReconRows] = useState<ReconRow[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);

  // Filters
  const [partnerFilter, setPartnerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Agreement form
  const [agrPartner, setAgrPartner] = useState('Urban Money');
  const [agrCategory, setAgrCategory] = useState<string>('All');
  const [agrType, setAgrType] = useState<'percentage' | 'fixed' | 'slab'>('percentage');
  const [agrRate, setAgrRate] = useState('');
  const [agrFixed, setAgrFixed] = useState('');
  const [agrTds, setAgrTds] = useState('5');
  const [agrConditions, setAgrConditions] = useState('');

  // Employee rule form
  const [ruleMember, setRuleMember] = useState('');
  const [ruleCategory, setRuleCategory] = useState('All');
  const [ruleShare, setRuleShare] = useState('');
  const [ruleIncentive, setRuleIncentive] = useState('0');

  // Reconciliation upload
  const [reconPartner, setReconPartner] = useState('Urban Money');
  const [reconFile, setReconFile] = useState<File | null>(null);
  const [uploadingRecon, setUploadingRecon] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (partnerFilter.trim()) qs.set('partner', partnerFilter.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);

      const [cRes, aRes, rRes] = await Promise.all([
        apiFetch(`/api/commissions?${qs.toString()}`, { cache: 'no-store' }),
        apiFetch('/api/commissions/agreements', { cache: 'no-store' }),
        isOwner ? apiFetch('/api/commissions/reconcile', { cache: 'no-store' }) : Promise.resolve(null),
      ]);

      if (cRes.ok) {
        const cd = await cRes.json();
        setRecords(cd.records || []);
        setUnlinkedCount((cd.unlinked_disbursements || []).length);
        if (cd.summary) setSummary(cd.summary);
        setLenderBreakdown(cd.lender_breakdown || []);
        setMonthlyTrend(cd.monthly_trend || []);
      }
      if (aRes.ok) {
        const ad = await aRes.json();
        setAgreements(ad.agreements || []);
        setEmpRules(ad.employee_rules || []);
        setMembers(ad.members || []);
        if (ad.migration_pending) setMigrationPending(true);
      }
      if (rRes && rRes.ok) {
        const rd = await rRes.json();
        setReconRows(rd.rows || []);
        if (rd.migration_pending) setMigrationPending(true);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isOwner, partnerFilter, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
        toast({ title: 'Synced Disbursed Loans', description: `${data.created || 0} new record(s) created.` });
        loadAll();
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
      toast({ title: 'Commission record updated' });
      loadAll();
    }
  }

  async function addAgreement(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiFetch('/api/commissions/agreements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partner_name: agrPartner,
        loan_category: agrCategory,
        commission_type: agrType,
        commission_rate: Number(agrRate) || 0,
        fixed_amount: Number(agrFixed) || 0,
        tds_pct: Number(agrTds) || 0,
        payout_conditions: agrConditions || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ title: 'Could not save agreement', description: data?.error || 'Error', variant: 'destructive' });
      return;
    }
    setAgrRate('');
    setAgrFixed('');
    setAgrConditions('');
    toast({ title: 'Partner commission agreement added' });
    loadAll();
  }

  async function deleteAgreement(id: string) {
    const res = await apiFetch(`/api/commissions/agreements?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Agreement removed' });
      loadAll();
    }
  }

  async function addEmployeeRule(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiFetch('/api/commissions/agreements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resource: 'employee_rules',
        rule_scope: 'employee',
        team_member_id: ruleMember || null,
        loan_category: ruleCategory,
        share_pct: Number(ruleShare) || 0,
        incentive_flat: Number(ruleIncentive) || 0,
      }),
    });
    if (res.ok) {
      setRuleShare('');
      setRuleIncentive('0');
      toast({ title: 'Employee share rule saved' });
      loadAll();
    }
  }

  async function uploadStatement(e: React.FormEvent) {
    e.preventDefault();
    if (!reconFile) {
      toast({ title: 'Select a file', description: 'Upload an .xlsx or .csv statement.', variant: 'destructive' });
      return;
    }
    setUploadingRecon(true);
    try {
      const fd = new FormData();
      fd.append('file', reconFile);
      fd.append('partner_name', reconPartner);
      const res = await apiFetch('/api/commissions/reconcile', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Upload failed', description: data?.error || 'Check file format.', variant: 'destructive' });
        return;
      }
      toast({
        title: `Processed ${data.total_rows} rows`,
        description: `Matched: ${data.counts?.matched || 0}, Mismatched: ${data.counts?.mismatched || 0}, Unmatched: ${data.counts?.unmatched || 0}, Duplicate: ${data.counts?.duplicate || 0}`,
      });
      setReconFile(null);
      loadAll();
    } finally {
      setUploadingRecon(false);
    }
  }

  async function reviewReconRow(id: string, reviewStatus: 'confirmed' | 'disputed', applyToCommission: boolean) {
    const res = await apiFetch('/api/commissions/reconcile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, review_status: reviewStatus, apply_to_commission: applyToCommission }),
    });
    if (res.ok) {
      toast({ title: applyToCommission ? 'Confirmed & applied to commission record' : `Marked as ${reviewStatus}` });
      loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Commission &amp; Payouts</h1>
          <p className="text-sm text-muted-foreground">
            Disbursement-verified DSA commission tracking for Banks, NBFCs, and partners like Urban Money.
          </p>
        </div>
        {isOwner ? (
          <Button onClick={syncDisbursements} disabled={syncing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            Sync Disbursed Loans {unlinkedCount > 0 ? `(${unlinkedCount} new)` : ''}
          </Button>
        ) : null}
      </div>

      {migrationPending ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-3 text-xs text-amber-800">
            Run <code>supabase/migrations/20261224000000_calls_whatsapp_commissions.sql</code> in Supabase SQL Editor to unlock Partner Agreements, Reconciliation, Employee Share Rules, and the 10-status pipeline.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><CardContent className="px-4 py-4"><div className="text-xs font-medium text-muted-foreground">Expected Commission</div><div className="mt-1 font-mono text-xl font-semibold tabular-nums text-foreground">{inr(summary.total_expected)}</div></CardContent></Card>
        <Card className="border-[#2DBF91]/35 bg-[#E5F7F0]/40 dark:border-[#2DBF91]/25 dark:bg-[#2DBF91]/10"><CardContent className="px-4 py-4"><div className="text-xs font-medium text-muted-foreground">Received Commission</div><div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0B3D2E] dark:text-[#2DBF91]">{inr(summary.total_received)}</div></CardContent></Card>
        <Card><CardContent className="px-4 py-4"><div className="text-xs font-medium text-muted-foreground">Pending / Outstanding</div><div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#D99A32]">{inr(summary.total_pending)}</div></CardContent></Card>
        <Card><CardContent className="px-4 py-4"><div className="text-xs font-medium text-muted-foreground">TDS Deducted · Employee Payable</div><div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-foreground">{inr(summary.total_tds)} <span className="text-muted-foreground">/</span> {inr(summary.total_employee_payable)}</div></CardContent></Card>
      </div>

      <Tabs defaultValue="pipeline" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          <TabsTrigger value="dashboard">Dashboard &amp; Trends</TabsTrigger>
          {isOwner ? <TabsTrigger value="agreements">Partner Agreements</TabsTrigger> : null}
          {isOwner ? <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger> : null}
          {isOwner ? <TabsTrigger value="employees">Employee Rules</TabsTrigger> : null}
          <TabsTrigger value="reports">Reports &amp; Exports</TabsTrigger>
        </TabsList>

        <TabsContent value="pipeline" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base"><IndianRupee className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Application-wise Commission Tracker</CardTitle>
                <CardDescription>Only actually Disbursed loan applications appear here. Sanctioned-only cases are excluded.</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input className="h-8 w-44 text-xs" placeholder="Filter lender / partner..." value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)} />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {COMMISSION_PIPELINE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {loading ? (
                <div className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer / Partner</TableHead>
                      {isOwner ? <TableHead>Employee</TableHead> : null}
                      <TableHead>Disbursed</TableHead>
                      <TableHead>Expected</TableHead>
                      <TableHead>Received</TableHead>
                      <TableHead>TDS</TableHead>
                      <TableHead>Emp. Payable</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.length === 0 ? (
                      <TableRow><TableCell colSpan={isOwner ? 8 : 7} className="py-8 text-center text-sm text-muted-foreground">No disbursed commission records match your filters.</TableCell></TableRow>
                    ) : records.map((r) => {
                      const lead = Array.isArray(r.loan_applications?.leads) ? r.loan_applications?.leads[0] : r.loan_applications?.leads;
                      return (
                        <TableRow key={r.id}>
                          <TableCell>
                            <div className="font-medium">{lead?.customer_name || 'Customer'}</div>
                            <div className="text-xs text-muted-foreground">{r.partner_name || r.loan_applications?.bank_name || ''} · {r.loan_category || lead?.loan_category || ''}</div>
                          </TableCell>
                          {isOwner ? <TableCell className="text-xs">{r.team_members?.name || 'Unassigned'}</TableCell> : null}
                          <TableCell className="text-xs">{inr(Number(r.disbursed_amount || 0))}</TableCell>
                          <TableCell className="text-xs">{inr(Number(r.expected_commission || 0))}</TableCell>
                          <TableCell>
                            {isOwner ? (
                              <Input
                                type="number"
                                className="h-7 w-24 text-xs"
                                defaultValue={r.received_commission ?? r.paid_commission ?? 0}
                                onBlur={(e) => {
                                  const v = Number(e.target.value) || 0;
                                  if (v !== Number(r.received_commission ?? r.paid_commission ?? 0)) {
                                    updateRecord(r.id, { received_commission: v });
                                  }
                                }}
                              />
                            ) : inr(Number(r.received_commission ?? r.paid_commission ?? 0))}
                          </TableCell>
                          <TableCell>
                            {isOwner ? (
                              <Input
                                type="number"
                                className="h-7 w-20 text-xs"
                                defaultValue={r.tds_deducted ?? 0}
                                onBlur={(e) => {
                                  const v = Number(e.target.value) || 0;
                                  if (v !== Number(r.tds_deducted ?? 0)) updateRecord(r.id, { tds_deducted: v });
                                }}
                              />
                            ) : inr(Number(r.tds_deducted || 0))}
                          </TableCell>
                          <TableCell className="text-xs">{inr(Number(r.employee_commission_payable || 0))}</TableCell>
                          <TableCell>
                            {isOwner ? (
                              <Select value={r.status} onValueChange={(v) => updateRecord(r.id, { status: v })}>
                                <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {COMMISSION_PIPELINE_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            ) : <Badge variant="secondary">{r.status}</Badge>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dashboard" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Monthly Commission Trend</CardTitle></CardHeader>
            <CardContent className="h-72">
              {monthlyTrend.length === 0 ? (
                <div className="py-16 text-center text-xs text-muted-foreground">No monthly data yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                    <XAxis dataKey="month" fontSize={11} stroke="#718078" />
                    <YAxis fontSize={11} stroke="#718078" />
                    <Tooltip formatter={(val: number) => inr(val)} />
                    <Legend />
                    <Bar dataKey="expected" name="Expected" fill="#0B3D2E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="received" name="Received" fill="#2DBF91" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Lender / Partner Breakdown</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Cases</TableHead><TableHead>Expected</TableHead><TableHead>Received</TableHead><TableHead>Pending</TableHead></TableRow></TableHeader>
                <TableBody>
                  {lenderBreakdown.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">No partner commission records yet.</TableCell></TableRow>
                  ) : lenderBreakdown.map((l) => (
                    <TableRow key={l.lender}>
                      <TableCell className="font-medium text-xs">{l.lender}</TableCell>
                      <TableCell className="text-xs">{l.cases}</TableCell>
                      <TableCell className="text-xs">{inr(l.expected)}</TableCell>
                      <TableCell className="text-xs text-[#16875D] dark:text-[#2DBF91]">{inr(l.received)}</TableCell>
                      <TableCell className="text-xs text-amber-700">{inr(l.pending)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {isOwner ? (
          <TabsContent value="agreements" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Lender / Partner Agreement</CardTitle>
                <CardDescription>Configure your actual agreement rates (no hardcoded Urban Money or bank rates). Supports Percentage, Fixed, or Slab-Based rules.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={addAgreement} className="grid gap-3 sm:grid-cols-3">
                  <div><Label className="text-xs">Partner / Lender Name</Label><Input value={agrPartner} onChange={(e) => setAgrPartner(e.target.value)} placeholder="e.g., Urban Money or HDFC Bank" required /></div>
                  <div>
                    <Label className="text-xs">Loan Category</Label>
                    <Select value={agrCategory} onValueChange={setAgrCategory}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All Categories</SelectItem>
                        {AGREEMENT_LOAN_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Type</Label>
                    <Select value={agrType} onValueChange={(v) => setAgrType(v as 'percentage' | 'fixed' | 'slab')}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percentage">Percentage (%)</SelectItem>
                        <SelectItem value="fixed">Fixed Amount (₹)</SelectItem>
                        <SelectItem value="slab">Slab-Based</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Commission Rate (%)</Label><Input type="number" step="0.01" value={agrRate} onChange={(e) => setAgrRate(e.target.value)} placeholder="e.g., 1.25" /></div>
                  <div><Label className="text-xs">Fixed Amount (₹)</Label><Input type="number" value={agrFixed} onChange={(e) => setAgrFixed(e.target.value)} placeholder="If fixed" /></div>
                  <div><Label className="text-xs">TDS (%)</Label><Input type="number" step="0.1" value={agrTds} onChange={(e) => setAgrTds(e.target.value)} /></div>
                  <div className="sm:col-span-2"><Label className="text-xs">Payout Conditions / Remarks</Label><Input value={agrConditions} onChange={(e) => setAgrConditions(e.target.value)} placeholder="Agreement reference or clawback clause..." /></div>
                  <div className="flex items-end"><Button type="submit" className="w-full"><Plus className="mr-1.5 h-4 w-4" /> Save Agreement</Button></div>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="overflow-x-auto pt-4">
                <Table>
                  <TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Category</TableHead><TableHead>Type</TableHead><TableHead>Rate / Fixed</TableHead><TableHead>TDS %</TableHead><TableHead>Conditions</TableHead><TableHead></TableHead></TableRow></TableHeader>
                  <TableBody>
                    {agreements.length === 0 ? (
                      <TableRow><TableCell colSpan={7} className="py-6 text-center text-xs text-muted-foreground">No agreements configured yet. Enter your official bank or Urban Money payout rates above.</TableCell></TableRow>
                    ) : agreements.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium text-xs">{a.partner_name}</TableCell>
                        <TableCell className="text-xs">{a.loan_category}</TableCell>
                        <TableCell className="text-xs capitalize">{a.commission_type}</TableCell>
                        <TableCell className="text-xs">{a.commission_type === 'fixed' ? inr(a.fixed_amount) : `${a.commission_rate}%`}</TableCell>
                        <TableCell className="text-xs">{a.tds_pct}%</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{a.payout_conditions || '—'}</TableCell>
                        <TableCell><Button size="icon" variant="ghost" onClick={() => deleteAgreement(a.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}

        {isOwner ? (
          <TabsContent value="reconciliation" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><FileSpreadsheet className="h-4 w-4 text-primary" /> Upload Partner Commission Statement (.xlsx / .csv)</CardTitle>
                <CardDescription>Rows are matched against expected commissions and flagged for manual review. Unverified payments are never auto-marked as Received.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={uploadStatement} className="flex flex-wrap items-end gap-3">
                  <div className="w-52"><Label className="text-xs">Partner Name</Label><Input value={reconPartner} onChange={(e) => setReconPartner(e.target.value)} /></div>
                  <div className="flex-1 min-w-[200px]"><Label className="text-xs">Statement File</Label><Input type="file" accept=".xlsx,.csv" onChange={(e) => setReconFile(e.target.files?.[0] || null)} /></div>
                  <Button type="submit" disabled={uploadingRecon}>
                    {uploadingRecon ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    Run Reconciliation
                  </Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="overflow-x-auto pt-4">
                <Table>
                  <TableHeader><TableRow><TableHead>Partner / Ref</TableHead><TableHead>Customer</TableHead><TableHead>Expected</TableHead><TableHead>Received</TableHead><TableHead>TDS</TableHead><TableHead>Diff</TableHead><TableHead>Match</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {reconRows.length === 0 ? (
                      <TableRow><TableCell colSpan={8} className="py-6 text-center text-xs text-muted-foreground">No statement rows uploaded yet.</TableCell></TableRow>
                    ) : reconRows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-xs"><div className="font-medium">{r.partner_name}</div><div className="text-muted-foreground">{r.application_ref || r.transaction_ref || '—'}</div></TableCell>
                        <TableCell className="text-xs">{r.customer_name || '—'}</TableCell>
                        <TableCell className="text-xs">{inr(r.expected_amount)}</TableCell>
                        <TableCell className="text-xs">{inr(r.received_amount)}</TableCell>
                        <TableCell className="text-xs">{inr(r.tds_amount)}</TableCell>
                        <TableCell className="text-xs font-medium">{inr(r.difference_amount)}</TableCell>
                        <TableCell><Badge variant={r.match_status === 'matched' ? 'default' : 'secondary'}>{r.match_status}</Badge></TableCell>
                        <TableCell>
                          {r.review_status === 'pending_review' ? (
                            <div className="flex gap-1">
                              {r.commission_record_id ? (
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => reviewReconRow(r.id, 'confirmed', true)}>
                                  <CheckCircle2 className="mr-1 h-3 w-3 text-[#16875D] dark:text-[#2DBF91]" /> Confirm &amp; Apply
                                </Button>
                              ) : null}
                              <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => reviewReconRow(r.id, 'disputed', false)}>Dispute</Button>
                            </div>
                          ) : <Badge variant="outline" className="text-xs capitalize">{r.review_status}</Badge>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}

        {isOwner ? (
          <TabsContent value="employees" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Employee Commission &amp; Incentive Rules</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={addEmployeeRule} className="grid gap-3 sm:grid-cols-5">
                  <div>
                    <Label className="text-xs">Employee</Label>
                    <Select value={ruleMember} onValueChange={setRuleMember}>
                      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Loan Category</Label>
                    <Select value={ruleCategory} onValueChange={setRuleCategory}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All</SelectItem>
                        {AGREEMENT_LOAN_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Share of Net (%)</Label><Input type="number" step="0.5" value={ruleShare} onChange={(e) => setRuleShare(e.target.value)} required /></div>
                  <div><Label className="text-xs">Flat Incentive (₹)</Label><Input type="number" value={ruleIncentive} onChange={(e) => setRuleIncentive(e.target.value)} /></div>
                  <div className="flex items-end"><Button type="submit" className="w-full">Add Rule</Button></div>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <Table>
                  <TableHeader><TableRow><TableHead>Scope</TableHead><TableHead>Employee / Role</TableHead><TableHead>Category</TableHead><TableHead>Share %</TableHead><TableHead>Incentive</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {empRules.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">No employee payout rules configured yet.</TableCell></TableRow>
                    ) : empRules.map((er) => (
                      <TableRow key={er.id}>
                        <TableCell className="text-xs capitalize">{er.rule_scope}</TableCell>
                        <TableCell className="text-xs">{members.find((m) => m.id === er.team_member_id)?.name || er.role_name || '—'}</TableCell>
                        <TableCell className="text-xs">{er.loan_category}</TableCell>
                        <TableCell className="text-xs">{er.share_pct}%</TableCell>
                        <TableCell className="text-xs">{inr(er.incentive_flat)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}

        <TabsContent value="reports" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {REPORT_CARDS.filter((r) => isOwner || r.key === 'employee').map((rc) => (
            <Card key={rc.key}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{rc.title}</CardTitle>
                <CardDescription className="text-xs">{rc.desc}</CardDescription>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/commissions/export?report=${rc.key}&format=csv`}><Download className="mr-1.5 h-3.5 w-3.5" /> CSV</a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/commissions/export?report=${rc.key}&format=xlsx`}><FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Excel</a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
