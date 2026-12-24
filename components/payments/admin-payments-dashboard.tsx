'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import ExcelJS from 'exceljs';
import {
  AlertCircle,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import {
  PAYMENT_PURPOSE_LABELS,
  PAYMENT_STATUS_META,
  csvSafeCell,
  formatINR,
  formatPaymentDate,
  purposeLabel,
  type PaymentRecord,
  type PaymentSummary,
} from '@/lib/payment-types';
import { downloadPaymentReceiptPdf } from '@/lib/payment-receipt';

type AdminPaymentsPayload = {
  migration_required: boolean;
  gateway_configured: boolean;
  service_role_configured: boolean;
  environment: 'sandbox' | 'production';
  summary: PaymentSummary;
  payments: PaymentRecord[];
  error?: string;
};

type DetailLogs = {
  audit_logs: Array<{ id: string; event: string; old_status: string | null; new_status: string | null; actor: string; created_at: string }>;
  webhook_events: Array<{ id: string; event_type: string; signature_valid: boolean; processed: boolean; processing_error: string | null; received_at: string }>;
};

export function AdminPaymentsDashboard() {
  const { apiFetch } = useAuth();
  const [data, setData] = useState<AdminPaymentsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [customerFilter, setCustomerFilter] = useState('');
  const [orderIdFilter, setOrderIdFilter] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('ALL');

  const [selected, setSelected] = useState<PaymentRecord | null>(null);
  const [detailLogs, setDetailLogs] = useState<DetailLogs | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [refundAmount, setRefundAmount] = useState('');
  const [refundNote, setRefundNote] = useState('');
  const [refunding, setRefunding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (customerFilter.trim()) qs.set('customer', customerFilter.trim());
      if (orderIdFilter.trim()) qs.set('order_id', orderIdFilter.trim());
      if (purposeFilter !== 'ALL') qs.set('purpose', purposeFilter);

      const res = await apiFetch(`/api/payments/admin?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not load payment management data.');
      } else {
        setData(json as AdminPaymentsPayload);
      }
    } catch {
      setError('Network error loading payment dashboard.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, fromDate, toDate, statusFilter, customerFilter, orderIdFilter, purposeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openDetail(p: PaymentRecord) {
    setSelected(p);
    setDetailLogs(null);
    setRefundAmount('');
    setRefundNote('');
    const res = await apiFetch(`/api/payments/admin?detail_order_id=${encodeURIComponent(p.order_id)}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json) setDetailLogs(json as DetailLogs);
    }
  }

  async function handleAdminVerify(orderId: string) {
    setVerifying(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Cashfree verification failed.');
      } else {
        setMessage(`Order ${orderId} verified: ${json?.payment?.status || 'updated'}.`);
        await loadData();
        if (json?.payment) setSelected(json.payment as PaymentRecord);
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleRefund(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setRefunding(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch('/api/payments/admin/refund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: selected.order_id,
          refund_amount: refundAmount ? Number(refundAmount) : undefined,
          refund_note: refundNote.trim() || 'Admin initiated refund',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not initiate refund.');
      } else {
        setMessage(`Refund ${json.refund_id} initiated (${json.refund_status}).`);
        setRefundAmount('');
        setRefundNote('');
        await loadData();
        await handleAdminVerify(selected.order_id);
      }
    } finally {
      setRefunding(false);
    }
  }

  function exportCsv() {
    if (!data?.payments?.length) return;
    const headers = [
      'Order ID', 'Receipt Number', 'Customer Name', 'Email', 'Mobile',
      'Purpose', 'Amount (INR)', 'Tax (INR)', 'Status', 'Payment Method',
      'Cashfree Payment ID', 'Bank Reference', 'Webhook Verified', 'Server Verified',
      'Refund Amount', 'Refund Status', 'Date',
    ];
    const lines = [
      headers.map(csvSafeCell).join(','),
      ...data.payments.map((p) =>
        [
          p.order_id, p.receipt_number || '', p.customer_name || '', p.customer_email || '',
          p.customer_mobile || '', purposeLabel(p.payment_purpose), p.amount, p.tax_amount || 0,
          p.status, p.payment_method || '', p.cf_payment_id || '', p.bank_reference || '',
          p.webhook_verified ? 'Yes' : 'No', p.server_verified ? 'Yes' : 'No',
          p.refund_amount ?? '', p.refund_status || '', p.payment_timestamp || p.created_at,
        ]
          .map(csvSafeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Vidhata-Payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportExcel() {
    if (!data?.payments?.length) return;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Payments');
    ws.columns = [
      { header: 'Order ID', key: 'order_id', width: 24 },
      { header: 'Receipt No', key: 'receipt_number', width: 22 },
      { header: 'Customer', key: 'customer_name', width: 22 },
      { header: 'Email', key: 'customer_email', width: 26 },
      { header: 'Purpose', key: 'purpose', width: 26 },
      { header: 'Amount (INR)', key: 'amount', width: 15 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Method', key: 'payment_method', width: 16 },
      { header: 'CF Payment ID', key: 'cf_payment_id', width: 20 },
      { header: 'Webhook Verified', key: 'webhook_verified', width: 16 },
      { header: 'Refund Amount', key: 'refund_amount', width: 15 },
      { header: 'Date', key: 'date', width: 22 },
    ];
    ws.getRow(1).font = { bold: true };
    for (const p of data.payments) {
      ws.addRow({
        order_id: p.order_id,
        receipt_number: p.receipt_number || '',
        customer_name: p.customer_name || '',
        customer_email: p.customer_email || '',
        purpose: purposeLabel(p.payment_purpose),
        amount: Number(p.amount || 0),
        status: p.status,
        payment_method: p.payment_method || '',
        cf_payment_id: p.cf_payment_id || '',
        webhook_verified: p.webhook_verified ? 'Yes' : 'No',
        refund_amount: Number(p.refund_amount || 0),
        date: formatPaymentDate(p.payment_timestamp || p.created_at),
      });
    }
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Vidhata-Payments-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground">Cashfree Payment Management</h2>
          <p className="text-xs text-muted-foreground">
            Monitor collections, verified webhooks, refunds, audit trails, and export transaction reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] font-medium uppercase">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
              {data.environment} {data.gateway_configured ? '· Ready' : '· Unconfigured'}
            </span>
          ) : null}
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data?.payments?.length}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportExcel} disabled={!data?.payments?.length}>
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      {data?.migration_required ? (
        <Card className="border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-amber-900 dark:text-amber-200">
              <Database className="h-4 w-4" /> Cashfree SQL Migration Required
            </CardTitle>
            <CardDescription className="text-xs text-amber-800 dark:text-amber-300">
              Run <code className="font-mono font-semibold">supabase/migrations/20261223000000_cashfree_payments.sql</code> in Supabase SQL Editor.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {data && (!data.gateway_configured || !data.service_role_configured) ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              {!data.gateway_configured ? 'Set CASHFREE_APP_ID, CASHFREE_SECRET_KEY, and CASHFREE_ENVIRONMENT in server secrets. ' : ''}
              {!data.service_role_configured ? 'Set SUPABASE_SERVICE_ROLE_KEY in server secrets for webhooks and authoritative payment writes.' : ''}
            </div>
          </div>
        </div>
      ) : null}

      {error ? <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">{error}</div> : null}
      {message ? <div className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-700/50 dark:bg-emerald-950/40 dark:text-emerald-300">{message}</div> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Transactions', value: String(s?.total_transactions ?? 0) },
          { label: 'Successful Payments', value: String(s?.successful_payments ?? 0) },
          { label: 'Failed / Cancelled', value: String(s?.failed_payments ?? 0) },
          { label: 'Pending Payments', value: String(s?.pending_payments ?? 0) },
          { label: 'Total Amount Collected', value: formatINR(s?.total_collected ?? 0) },
          { label: 'Total Refunds', value: formatINR(s?.total_refunds ?? 0) },
          { label: "Today's Collections", value: formatINR(s?.today_collections ?? 0) },
          { label: 'Monthly Collections', value: formatINR(s?.monthly_collections ?? 0) },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-border">
            <CardHeader className="pb-1.5">
              <CardDescription className="text-xs">{kpi.label}</CardDescription>
              <CardTitle className="font-mono text-2xl font-bold tabular-nums text-foreground">
                {kpi.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Filter Transactions</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <Label className="text-[11px]">From Date</Label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mt-1 h-9 text-xs" />
          </div>
          <div>
            <Label className="text-[11px]">To Date</Label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mt-1 h-9 text-xs" />
          </div>
          <div>
            <Label className="text-[11px]">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                {Object.keys(PAYMENT_STATUS_META).map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[11px]">Purpose</Label>
            <Select value={purposeFilter} onValueChange={setPurposeFilter}>
              <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Purposes</SelectItem>
                {Object.entries(PAYMENT_PURPOSE_LABELS).map(([k, lbl]) => <SelectItem key={k} value={k}>{lbl}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[11px]">Customer</Label>
            <Input value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} placeholder="Name, email, phone" className="mt-1 h-9 text-xs" />
          </div>
          <div>
            <Label className="text-[11px]">Order ID</Label>
            <Input value={orderIdFilter} onChange={(e) => setOrderIdFilter(e.target.value)} placeholder="VF_..." className="mt-1 h-9 font-mono text-xs" />
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-4">
          {loading && !data ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : !data?.payments?.length ? (
            <p className="py-10 text-center text-xs text-muted-foreground">No payment transactions match the selected filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Order ID</th>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 pr-3 font-medium">Purpose</th>
                    <th className="py-2.5 pr-3 font-medium">Amount</th>
                    <th className="py-2.5 pr-3 font-medium">Method</th>
                    <th className="py-2.5 pr-3 font-medium">Verification</th>
                    <th className="py-2.5 pr-3 font-medium">Date</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.payments.map((p) => {
                    const meta = PAYMENT_STATUS_META[p.status] || PAYMENT_STATUS_META.PENDING;
                    return (
                      <tr key={p.id} className="hover:bg-muted/20">
                        <td className="py-3 pr-3 font-mono font-medium text-foreground">{p.order_id}</td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-foreground">{p.customer_name || '—'}</div>
                          <div className="text-[11px] text-muted-foreground">{p.customer_email || p.customer_mobile || ''}</div>
                        </td>
                        <td className="py-3 pr-3 text-foreground">{purposeLabel(p.payment_purpose)}</td>
                        <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-foreground">{formatINR(p.amount, p.currency)}</td>
                        <td className="py-3 pr-3 text-muted-foreground">{p.payment_method || '—'}</td>
                        <td className="py-3 pr-3 text-[11px] text-muted-foreground">
                          {p.server_verified ? 'API Verified' : 'Unverified'}
                          {p.webhook_verified ? ' · Webhook' : ''}
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">{formatPaymentDate(p.payment_timestamp || p.created_at)}</td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => openDetail(p)}>
                            <Eye className="mr-1 h-3.5 w-3.5" /> View
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">Transaction Detail</DialogTitle>
            <DialogDescription className="font-mono text-xs">{selected?.order_id}</DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="space-y-5 text-xs">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div><span className="text-muted-foreground">Customer:</span> <span className="font-medium text-foreground">{selected.customer_name || '—'}</span></div>
                <div><span className="text-muted-foreground">Email:</span> <span className="text-foreground">{selected.customer_email || '—'}</span></div>
                <div><span className="text-muted-foreground">Mobile:</span> <span className="font-mono text-foreground">{selected.customer_mobile || '—'}</span></div>
                <div><span className="text-muted-foreground">Purpose:</span> <span className="text-foreground">{purposeLabel(selected.payment_purpose)}</span></div>
                <div><span className="text-muted-foreground">Amount:</span> <span className="font-mono font-semibold text-foreground">{formatINR(selected.amount, selected.currency)}</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className="font-semibold text-foreground">{selected.status}</span></div>
                <div><span className="text-muted-foreground">CF Payment ID:</span> <span className="font-mono text-foreground">{selected.cf_payment_id || '—'}</span></div>
                <div><span className="text-muted-foreground">Bank Ref:</span> <span className="font-mono text-foreground">{selected.bank_reference || '—'}</span></div>
                <div><span className="text-muted-foreground">Receipt #:</span> <span className="font-mono text-foreground">{selected.receipt_number || '—'}</span></div>
                <div><span className="text-muted-foreground">Environment:</span> <span className="font-mono uppercase text-foreground">{selected.environment || 'sandbox'}</span></div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={verifying} onClick={() => handleAdminVerify(selected.order_id)}>
                  {verifying ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                  Re-verify with Cashfree
                </Button>
                {selected.status === 'SUCCESS' || selected.status === 'REFUNDED' ? (
                  <Button size="sm" onClick={() => downloadPaymentReceiptPdf(selected)}>
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download Receipt PDF
                  </Button>
                ) : null}
              </div>

              {selected.status === 'SUCCESS' ? (
                <form onSubmit={handleRefund} className="space-y-2.5 rounded-md border border-border bg-muted/20 p-3.5">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <RotateCcw className="h-3.5 w-3.5" /> Initiate Cashfree Refund
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      type="number"
                      min={1}
                      step="0.01"
                      placeholder={`Amount (max ${Number(selected.amount) - Number(selected.refund_amount || 0)})`}
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Input
                      placeholder="Refund reason / note"
                      value={refundNote}
                      onChange={(e) => setRefundNote(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="destructive" disabled={refunding}>
                    {refunding ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                    Submit Refund
                  </Button>
                </form>
              ) : null}

              {detailLogs ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-md border border-border p-3">
                    <div className="mb-2 font-semibold text-foreground">Audit Timeline</div>
                    {detailLogs.audit_logs.length === 0 ? (
                      <p className="text-muted-foreground">No audit entries.</p>
                    ) : (
                      <div className="space-y-2">
                        {detailLogs.audit_logs.map((l) => (
                          <div key={l.id} className="border-b border-border pb-1.5 last:border-0">
                            <div className="font-medium text-foreground">{l.event}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {l.old_status || '—'} → {l.new_status || '—'} · {l.actor}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="rounded-md border border-border p-3">
                    <div className="mb-2 font-semibold text-foreground">Webhook Events</div>
                    {detailLogs.webhook_events.length === 0 ? (
                      <p className="text-muted-foreground">No webhook deliveries logged.</p>
                    ) : (
                      <div className="space-y-2">
                        {detailLogs.webhook_events.map((w) => (
                          <div key={w.id} className="border-b border-border pb-1.5 last:border-0">
                            <div className="font-medium text-foreground">{w.event_type}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Sig: {w.signature_valid ? 'Valid' : 'Invalid'} · {w.processed ? 'Processed' : 'Pending'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
