'use client';

import { useEffect, useMemo, useState } from 'react';
import { Scale } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { FreshnessBadge, SafeExternalLink } from '@/components/freshness-badge';
import { useLenderData } from '@/lib/use-lender-data';
import { PRODUCT_OPTIONS } from '@/lib/products';
import { calcEmi } from '@/lib/forecasting';
import { formatRateDisplay, loadVerificationMeta, type VerificationMetaMap } from '@/lib/bank-verification';
import type { Lender } from '@/lib/types';

function inr(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

export default function ComparePage() {
  const { lenders, products, loading, error } = useLenderData();
  const [productName, setProductName] = useState<string>('Personal Loan');
  const [amount, setAmount] = useState(1000000);
  const [tenure, setTenure] = useState(60);
  const [metaMap, setMetaMap] = useState<VerificationMetaMap>({});

  useEffect(() => {
    loadVerificationMeta().then(setMetaMap).catch(() => {});
  }, []);

  const offers = useMemo(() => {
    const byLender = new Map<string, Lender>(lenders.map(l => [l.id, l]));
    return products
      .filter(p => p.is_active && p.product_name === productName && byLender.has(p.lender_id))
      .filter(p => (p.min_amount == null || amount >= p.min_amount) && (p.max_amount == null || amount <= p.max_amount))
      .map(p => {
        const mid = p.interest_min != null && p.interest_max != null ? (p.interest_min + p.interest_max) / 2 : null;
        return {
          product: p,
          lender: byLender.get(p.lender_id)!,
          midRate: mid,
          emi: mid != null ? Math.round(calcEmi(amount, mid, tenure)) : null,
          totalInterest: mid != null ? Math.round(calcEmi(amount, mid, tenure) * tenure - amount) : null,
        };
      })
      .sort((a, b) => {
        if (a.midRate == null) return 1;
        if (b.midRate == null) return -1;
        return a.midRate - b.midRate;
      });
  }, [lenders, products, productName, amount, tenure]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Loan Comparison</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare published rates across all lenders for a product, amount and tenure. Estimated
          EMI uses the midpoint of each lender&apos;s advertised rate band.
        </p>
      </div>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="grid gap-4 py-4 sm:grid-cols-3">
          <div>
            <label className="text-sm font-medium">Loan Product</label>
            <Select value={productName} onValueChange={setProductName}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>{PRODUCT_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">Loan Amount (₹)</label>
            <input
              type="number"
              value={amount}
              onChange={e => setAmount(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Tenure (months)</label>
            <input
              type="number"
              value={tenure}
              onChange={e => setTenure(Math.max(1, Number(e.target.value) || 0))}
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Lender</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Interest Band</TableHead>
              <TableHead>Est. EMI (mid rate)</TableHead>
              <TableHead>Total Interest</TableHead>
              <TableHead>Processing Fee</TableHead>
              <TableHead>Tenure Range</TableHead>
              <TableHead>Verified</TableHead>
              <TableHead>Apply</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 9 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : offers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                  No lenders currently offer {productName} within this amount and tenure. Try
                  adjusting the inputs.
                </TableCell>
              </TableRow>
            ) : (
              offers.map(o => {
                const meta = metaMap[o.product.id];
                const applyCheck = meta?.link_checks?.apply_url;
                const linkBroken = Boolean(
                  applyCheck && ['broken', 'soft_404', 'unreachable', 'domain_mismatch'].includes(applyCheck.status)
                );
                return (
                  <TableRow key={o.product.id} className="hover:bg-accent/50/60">
                    <TableCell>
                      <div className="font-medium text-foreground">{o.lender.brand_name || o.lender.legal_name}</div>
                      <div className="text-xs text-muted-foreground">{o.lender.legal_name}</div>
                    </TableCell>
                    <TableCell className="text-sm">{o.lender.category}</TableCell>
                    <TableCell className="text-sm">
                      {formatRateDisplay(o.product.interest_min, o.product.interest_max)}
                    </TableCell>
                    <TableCell className="text-sm font-medium">{o.emi != null ? `${inr(o.emi)}/mo` : '—'}</TableCell>
                    <TableCell className="text-sm">{o.totalInterest != null ? inr(o.totalInterest) : '—'}</TableCell>
                    <TableCell className="text-sm">{o.product.processing_fee_pct != null ? `${o.product.processing_fee_pct}%` : 'Not Available'}</TableCell>
                    <TableCell className="text-sm">
                      {o.product.tenure_min_months != null ? `${o.product.tenure_min_months}–${o.product.tenure_max_months} mo` : 'Not Available'}
                    </TableCell>
                    <TableCell className="text-sm">
                      <FreshnessBadge
                        compact
                        lastVerifiedAt={meta?.last_verified_at || o.product.last_verified_at}
                        sourceUnavailable={meta?.source_unavailable}
                        linkBroken={linkBroken}
                      />
                    </TableCell>
                    <TableCell>
                      <SafeExternalLink
                        href={o.product.official_application_url}
                        label="Official page"
                        broken={linkBroken}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Scale className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> How to read this table
          </CardTitle>
          <CardDescription>
            Rates shown are each lender&apos;s published range; your final rate depends on credit
            profile, employer category, income and loan specifics. A lower EMI with a longer tenure
            usually means more total interest paid.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
