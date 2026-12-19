'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useLenderData } from '@/lib/use-lender-data';
import { getSupabase } from '@/lib/supabase';
import { PRODUCT_OPTIONS } from '@/lib/products';

type RecentForecast = {
  id: string;
  customer_name: string;
  loan_type: string;
  required_amount: number;
  cibil_score: number | null;
  strong_matches: number;
  potential_matches: number;
  manual_review_count: number;
  rejected_count: number;
  created_at: string;
};

export default function DashboardPage() {
  const { lenders, products, loading, error } = useLenderData();
  const [forecasts, setForecasts] = useState<RecentForecast[]>([]);
  const [forecastsLoading, setForecastsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabase();
    if (!supabase) {
      setForecastsLoading(false);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from('forecasts')
        .select('id, customer_name, loan_type, required_amount, cibil_score, strong_matches, potential_matches, manual_review_count, rejected_count, created_at')
        .order('created_at', { ascending: false })
        .limit(8);
      if (!cancelled) {
        setForecasts((data || []) as RecentForecast[]);
        setForecastsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const verified = products.filter(p => p.verification_status === 'Verified').length;
  const pending = products.length - verified;
  const activeLenders = lenders.filter(l => l.is_active).length;
  const productCount = new Set(products.map(p => p.product_name)).size;
  const strongTotal = forecasts.reduce((s, f) => s + (f.strong_matches || 0), 0);
  const manualTotal = forecasts.reduce((s, f) => s + (f.manual_review_count || 0), 0);

  const kpis = [
    { label: 'Total Lenders', value: activeLenders, icon: Building2, hint: `${lenders.length} total incl. inactive` },
    { label: 'Loan Products', value: productCount, icon: Banknote, hint: `${products.length} lender-product policies` },
    { label: 'Verified Policies', value: verified, icon: CheckCircle2, hint: 'Checked against official sources' },
    { label: 'Pending Verification', value: pending, icon: ClipboardCheck, hint: 'Needs admin review' },
    { label: 'Forecasts Generated', value: forecasts.length >= 8 ? '8+' : forecasts.length, icon: FileSearch, hint: 'Most recent sessions' },
    { label: 'Strong Policy Matches', value: strongTotal, icon: TrendingUp, hint: 'Across recent forecasts' },
    { label: 'Manual Review Cases', value: manualTotal, icon: ShieldAlert, hint: 'Across recent forecasts' },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-primary p-6 text-white sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Loan Forecasting Dashboard</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/80">
          Match customer profiles against {activeLenders} Indian banks, NBFCs and housing finance
          companies. Every recommendation is based on published lender policies — never on
          invented approval odds.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild className="bg-emerald-600 text-white hover:bg-emerald-700">
            <Link href="/forecast">
              <FileSearch className="mr-2 h-4 w-4" /> New Loan Forecast
            </Link>
          </Button>
          <Button asChild variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
            <Link href="/lenders">Browse Lender Database</Link>
          </Button>
        </div>
      </div>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          : kpis.map(kpi => (
              <Card key={kpi.label} className="transition-shadow hover:shadow-md">
                <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{kpi.label}</span>
                    <kpi.icon className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900">{kpi.value}</div>
                  <div className="text-[11px] text-muted-foreground">{kpi.hint}</div>
                </CardContent>
              </Card>
            ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Forecasts</CardTitle>
          <CardDescription>The latest customer analyses run by your team</CardDescription>
        </CardHeader>
        <CardContent>
          {forecastsLoading ? (
            <Skeleton className="h-32 rounded-lg" />
          ) : forecasts.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No forecasts yet. Run your first customer analysis to see results here.
              </p>
              <Button asChild className="mt-4 bg-primary text-white hover:bg-primary/90">
                <Link href="/forecast">Create First Forecast</Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">Customer</th>
                    <th className="pb-2 pr-4 font-medium">Loan</th>
                    <th className="pb-2 pr-4 font-medium">Amount</th>
                    <th className="pb-2 pr-4 font-medium">CIBIL</th>
                    <th className="pb-2 pr-4 font-medium">Matches</th>
                    <th className="pb-2 font-medium">When</th>
                  </tr>
                </thead>
                <tbody>
                  {forecasts.map(f => (
                    <tr key={f.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{f.customer_name}</td>
                      <td className="py-2.5 pr-4">{f.loan_type}</td>
                      <td className="py-2.5 pr-4">₹{Number(f.required_amount).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pr-4">{f.cibil_score ?? '—'}</td>
                      <td className="py-2.5 pr-4">
                        <div className="flex gap-1.5">
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">{f.strong_matches} strong</Badge>
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">{f.potential_matches} potential</Badge>
                          {f.manual_review_count > 0 ? (
                            <Badge variant="outline" className="border-red-200 text-red-700">{f.manual_review_count} review</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {new Date(f.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Supported Loan Categories</CardTitle>
          <CardDescription>Only lenders offering the selected product are matched</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {PRODUCT_OPTIONS.map(p => {
            const count = new Set(products.filter(x => x.product_name === p).map(x => x.lender_id)).size;
            return (
              <Badge key={p} variant="secondary" className="px-3 py-1.5 text-sm">
                {p} · {count} lenders
              </Badge>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
