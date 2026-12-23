'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Download, Eye, Loader2, RefreshCw, Search } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import {
  PAYMENT_STATUS_META,
  formatINR,
  formatPaymentDate,
  purposeLabel,
  type PaymentRecord,
} from '@/lib/payment-types';
import { downloadPaymentReceiptPdf } from '@/lib/payment-receipt';

export function PaymentHistoryTable() {
  const { apiFetch } = useAuth();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<PaymentRecord | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/payments/history', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      setMigrationRequired(Boolean(data?.migration_required));
      if (!res.ok) {
        setError(data?.error || 'Could not load payment history.');
      } else {
        setPayments((data?.payments || []) as PaymentRecord[]);
      }
    } catch {
      setError('Network error loading payment history.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleVerify(orderId: string) {
    setVerifyingId(orderId);
    setError(null);
    try {
      const res = await apiFetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not verify payment status with Cashfree.');
      } else {
        await load();
        if (data?.payment && selected?.order_id === orderId) {
          setSelected(data.payment as PaymentRecord);
        }
      }
    } finally {
      setVerifyingId(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.order_id} ${p.cf_payment_id || ''} ${p.customer_name || ''} ${p.payment_purpose || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [payments, query, statusFilter]);

  return (
    <Card className="border-border">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Your Payment History</CardTitle>
            <CardDescription className="text-xs">
              View verified payments, re-check pending orders, and download digital receipts.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {migrationRequired ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <Database className="h-4 w-4" />
              Payment migration pending
            </div>
            <p className="mt-1">Run <code className="font-mono">supabase/migrations/20261223000000_cashfree_payments.sql</code> in Supabase SQL Editor.</p>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order ID, transaction ID, purpose..."
              className="h-9 pl-8 text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[150px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {Object.keys(PAYMENT_STATUS_META).map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading && payments.length === 0 ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">No matching payment records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Order ID</th>
                  <th className="py-2.5 pr-3 font-medium">Purpose</th>
                  <th className="py-2.5 pr-3 font-medium">Amount</th>
                  <th className="py-2.5 pr-3 font-medium">Method</th>
                  <th className="py-2.5 pr-3 font-medium">Transaction ID</th>
                  <th className="py-2.5 pr-3 font-medium">Date</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((p) => {
                  const meta = PAYMENT_STATUS_META[p.status] || PAYMENT_STATUS_META.PENDING;
                  const canReceipt = p.status === 'SUCCESS' || p.status === 'REFUNDED';
                  return (
                    <tr key={p.id} className="hover:bg-muted/20">
                      <td className="py-3 pr-3 font-mono font-medium text-foreground">{p.order_id}</td>
                      <td className="py-3 pr-3 text-foreground">{purposeLabel(p.payment_purpose)}</td>
                      <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-foreground">
                        {formatINR(p.amount, p.currency)}
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground">{p.payment_method || '—'}</td>
                      <td className="py-3 pr-3 font-mono text-muted-foreground">{p.cf_payment_id || '—'}</td>
                      <td className="py-3 pr-3 text-muted-foreground">
                        {formatPaymentDate(p.payment_timestamp || p.created_at)}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(p.status === 'PENDING' || p.status === 'CREATED') ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              disabled={verifyingId === p.order_id}
                              onClick={() => handleVerify(p.order_id)}
                            >
                              {verifyingId === p.order_id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Verify'}
                            </Button>
                          ) : null}
                          {canReceipt ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => downloadPaymentReceiptPdf(p)}
                            >
                              <Download className="mr-1 h-3 w-3" /> Receipt
                            </Button>
                          ) : null}
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setSelected(p)} aria-label="View payment details">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Payment Details</DialogTitle>
            <DialogDescription className="font-mono text-xs">{selected?.order_id}</DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between"><span className="text-muted-foreground">Customer</span><span className="font-medium text-foreground">{selected.customer_name || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Purpose</span><span className="text-foreground">{purposeLabel(selected.payment_purpose)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-mono font-semibold tabular-nums text-foreground">{formatINR(selected.amount, selected.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className="font-medium text-foreground">{selected.status}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cashfree Payment ID</span><span className="font-mono text-foreground">{selected.cf_payment_id || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Payment Method</span><span className="text-foreground">{selected.payment_method || '—'}</span></div>
              {selected.bank_reference ? <div className="flex justify-between"><span className="text-muted-foreground">Bank Reference</span><span className="font-mono text-foreground">{selected.bank_reference}</span></div> : null}
              <div className="flex justify-between"><span className="text-muted-foreground">Date</span><span className="text-foreground">{formatPaymentDate(selected.payment_timestamp || selected.created_at)}</span></div>
              {selected.receipt_number ? <div className="flex justify-between"><span className="text-muted-foreground">Receipt Number</span><span className="font-mono text-foreground">{selected.receipt_number}</span></div> : null}
              {selected.failure_reason ? <div className="rounded-md bg-destructive/10 p-2 text-destructive">{selected.failure_reason}</div> : null}
              <div className="flex justify-end gap-2 pt-3">
                {selected.status === 'SUCCESS' || selected.status === 'REFUNDED' ? (
                  <Button size="sm" onClick={() => downloadPaymentReceiptPdf(selected)}>
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download Receipt PDF
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={verifyingId === selected.order_id} onClick={() => handleVerify(selected.order_id)}>
                    Verify with Cashfree
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
