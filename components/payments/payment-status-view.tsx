'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';
import {
  formatINR,
  formatPaymentDate,
  purposeLabel,
  type PaymentRecord,
} from '@/lib/payment-types';
import { downloadPaymentReceiptPdf } from '@/lib/payment-receipt';

type Mode = 'auto' | 'success' | 'failure' | 'pending';

export function PaymentStatusView({ mode = 'auto' }: { mode?: Mode }) {
  const params = useSearchParams();
  const { apiFetch } = useAuth();
  const orderId = params.get('order_id') || '';
  const sig = params.get('sig') || '';

  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [loading, setLoading] = useState(Boolean(orderId));
  const [error, setError] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);

  const verifyOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ order_id: orderId });
      if (sig) qs.set('sig', sig);
      const res = await apiFetch(`/api/payments/verify?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not verify payment status.');
      } else if (data?.payment) {
        setPayment(data.payment as PaymentRecord);
      }
    } catch {
      setError('Network error verifying payment with Cashfree.');
    } finally {
      setLoading(false);
    }
  }, [orderId, sig, apiFetch]);

  useEffect(() => {
    verifyOrder();
  }, [verifyOrder]);

  // Automatically poll while payment remains PENDING or CREATED (max 12 polls ~ 60s)
  useEffect(() => {
    if (!orderId || pollCount >= 12) return;
    const status = payment?.status;
    if (status === 'PENDING' || status === 'CREATED') {
      const timer = setTimeout(() => {
        setPollCount((c) => c + 1);
        verifyOrder();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [orderId, payment?.status, pollCount, verifyOrder]);

  const effectiveStatus = payment?.status;

  if (!orderId) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <Card className="border-border text-center">
          <CardHeader>
            <CardTitle className="text-lg">Missing Order Reference</CardTitle>
            <CardDescription className="text-xs">
              Payment confirmations always require a valid Order ID verified with Cashfree.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/pay">Start a Payment</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl py-12">
      <Card className="border-border">
        <CardHeader className="text-center">
          {loading && !payment ? (
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Loader2 className="h-6 w-6 animate-spin text-[#16875D] dark:text-[#2DBF91]" />
            </div>
          ) : effectiveStatus === 'SUCCESS' || effectiveStatus === 'REFUNDED' ? (
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60">
              <CheckCircle2 className="h-7 w-7 text-[#16875D] dark:text-[#2DBF91] dark:text-emerald-400" />
            </div>
          ) : effectiveStatus === 'FAILED' || effectiveStatus === 'CANCELLED' ? (
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-950/60">
              <XCircle className="h-7 w-7 text-red-600 dark:text-red-400" />
            </div>
          ) : (
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/60">
              <Clock className="h-7 w-7 text-amber-600 dark:text-amber-400" />
            </div>
          )}

          <CardTitle className="text-xl">
            {loading && !payment
              ? 'Verifying Payment...'
              : effectiveStatus === 'SUCCESS'
                ? 'Payment Successful'
                : effectiveStatus === 'REFUNDED'
                  ? 'Payment Refunded'
                  : effectiveStatus === 'FAILED'
                    ? 'Payment Failed'
                    : effectiveStatus === 'CANCELLED'
                      ? 'Payment Cancelled'
                      : mode === 'failure'
                        ? 'Payment Not Completed'
                        : 'Payment Is Being Verified'}
          </CardTitle>
          <CardDescription className="text-xs">
            {effectiveStatus === 'SUCCESS'
              ? 'Your payment has been authoritatively verified with Cashfree Payments.'
              : effectiveStatus === 'REFUNDED'
                ? 'This transaction has been refunded.'
                : effectiveStatus === 'FAILED' || effectiveStatus === 'CANCELLED'
                  ? payment?.failure_reason || 'The transaction did not complete. No successful charge was recorded.'
                  : 'Please stay on this page while we confirm final payment status from Cashfree.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          {payment ? (
            <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-4 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Order ID</span>
                <span className="font-mono font-medium text-foreground">{payment.order_id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {formatINR(payment.amount, payment.currency)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Purpose</span>
                <span className="text-foreground">{purposeLabel(payment.payment_purpose)}</span>
              </div>
              {payment.cf_payment_id ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Transaction Reference</span>
                  <span className="font-mono text-foreground">{payment.cf_payment_id}</span>
                </div>
              ) : null}
              {payment.payment_method ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Payment Method</span>
                  <span className="text-foreground">{payment.payment_method}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Payment Date</span>
                <span className="text-foreground">
                  {formatPaymentDate(payment.payment_timestamp || payment.server_verified_at || payment.created_at)}
                </span>
              </div>
              {payment.receipt_number ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Receipt Number</span>
                  <span className="font-mono font-medium text-foreground">{payment.receipt_number}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {effectiveStatus === 'SUCCESS' || effectiveStatus === 'REFUNDED' ? (
              <Button onClick={() => payment && downloadPaymentReceiptPdf(payment)}>
                <Download className="mr-1.5 h-4 w-4" />
                Download Receipt (PDF)
              </Button>
            ) : null}

            {effectiveStatus === 'FAILED' || effectiveStatus === 'CANCELLED' ? (
              <Button asChild className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B]">
                <Link href="/pay">Retry Payment</Link>
              </Button>
            ) : null}

            {(!effectiveStatus || effectiveStatus === 'PENDING' || effectiveStatus === 'CREATED') ? (
              <Button variant="outline" onClick={verifyOrder} disabled={loading}>
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Check Status Now
              </Button>
            ) : null}

            <Button asChild variant="outline">
              <Link href="/payments">View Payment History</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
