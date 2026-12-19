'use client';

import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useLenderData } from '@/lib/use-lender-data';
import { PRODUCT_OPTIONS } from '@/lib/products';
import type { Lender, LoanProduct } from '@/lib/types';

const CATEGORIES = ['All', 'Public Sector Bank', 'Private Bank', 'Small Finance Bank', 'NBFC', 'Housing Finance Company'];

export default function LendersPage() {
  const { lenders, products, loading, error } = useLenderData();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [product, setProduct] = useState('All');

  const rows = useMemo(() => {
    const byLender = new Map<string, Lender>(lenders.map(l => [l.id, l]));
    return products
      .filter(p => byLender.has(p.lender_id))
      .filter(p => category === 'All' || byLender.get(p.lender_id)!.category === category)
      .filter(p => product === 'All' || p.product_name === product)
      .filter(p => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        const l = byLender.get(p.lender_id)!;
        return (
          l.legal_name.toLowerCase().includes(q) ||
          (l.brand_name || '').toLowerCase().includes(q) ||
          p.product_name.toLowerCase().includes(q)
        );
      })
      .map(p => ({ product: p, lender: byLender.get(p.lender_id)! }))
      .sort((a, b) => a.lender.legal_name.localeCompare(b.lender.legal_name));
  }, [lenders, products, search, category, product]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lender Database</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {lenders.length} institutions · {products.length} product policies. Fields marked
          &ldquo;Not Disclosed&rdquo; are not published by the lender and need verification.
        </p>
      </div>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search lender or product..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-full sm:w-52"><SelectValue /></SelectTrigger>
          <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={product} onValueChange={setProduct}>
          <SelectTrigger className="w-full sm:w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Products</SelectItem>
            {PRODUCT_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead>Lender</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Amount Range</TableHead>
              <TableHead>Interest</TableHead>
              <TableHead>Min Income</TableHead>
              <TableHead>Min CIBIL</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Apply</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 9 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                  No matching lender products found.
                </TableCell>
              </TableRow>
            ) : (
              rows.map(({ lender, product: p }) => (
                <TableRow key={p.id} className="hover:bg-slate-50/60">
                  <TableCell>
                    <div className="font-medium text-slate-900">{lender.brand_name || lender.legal_name}</div>
                    <div className="text-xs text-muted-foreground">{lender.legal_name}</div>
                  </TableCell>
                  <TableCell className="text-sm">{lender.category}</TableCell>
                  <TableCell className="text-sm">{p.product_name}</TableCell>
                  <TableCell className="text-sm">
                    {p.min_amount != null || p.max_amount != null
                      ? `${p.min_amount != null ? '₹' + Number(p.min_amount).toLocaleString('en-IN') : '—'} – ${p.max_amount != null ? '₹' + Number(p.max_amount).toLocaleString('en-IN') : '—'}`
                      : 'Not Disclosed'}
                  </TableCell>
                  <TableCell className="text-sm">
                    {p.interest_min != null ? `${p.interest_min}%–${p.interest_max}%` : 'Not Disclosed'}
                  </TableCell>
                  <TableCell className="text-sm">
                    {p.min_income_monthly != null ? '₹' + Number(p.min_income_monthly).toLocaleString('en-IN') : 'Not Disclosed'}
                  </TableCell>
                  <TableCell className="text-sm">{p.min_credit_score ?? 'Not Disclosed'}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={p.verification_status === 'Verified'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'}
                    >
                      {p.verification_status || 'Needs Verification'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {p.official_application_url ? (
                      <a
                        href={p.official_application_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        Apply <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">Link unavailable</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
