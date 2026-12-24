'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';
import type { NlSearchResult } from '@/lib/ai-types';

const EXAMPLE_QUERIES = [
  'Show hot leads from this month',
  'Find customers with pending documents',
  'Show business loan leads assigned to me',
  'Find applications pending for more than 15 days',
  'Show customers with follow-ups due today',
];

function fmtINR(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  return `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;
}

export function AiSearchBar({ compact = false }: { compact?: boolean }) {
  const { apiFetch } = useAuth();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NlSearchResult | null>(null);

  async function runSearch(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 3) {
      setError('Enter at least 3 characters to search.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not run smart search.');
        return;
      }
      setResult(json as NlSearchResult);
    } catch {
      setError('Network error running smart CRM search.');
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    runSearch(query);
  }

  return (
    <Card className="border-border">
      <CardHeader className={compact ? 'pb-3' : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
          Natural Language CRM Search
        </CardTitle>
        <CardDescription className="text-xs">
          Ask in plain English. Queries convert into safe, role-scoped CRM filters that respect Supabase permissions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Show hot leads from this month..."
              className="pl-9 text-sm"
            />
          </div>
          <Button
            type="submit"
            disabled={loading}
            className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Search
          </Button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setQuery(ex);
                runSearch(ex);
              }}
              className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-[#2DBF91]/50 hover:text-foreground"
            >
              {ex}
            </button>
          ))}
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        {result ? (
          <div className="space-y-3 rounded-lg border border-border bg-background p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-foreground">{result.interpreted_summary}</span>
                <span className="ml-2 font-mono text-muted-foreground">({result.total} result{result.total === 1 ? '' : 's'})</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />
                {result.scope_note}
              </span>
            </div>

            {result.total === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No matching CRM records found for this query within your access scope.
              </p>
            ) : result.entity === 'applications' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Customer</th>
                      <th className="py-2 pr-3 font-medium">Bank / Product</th>
                      <th className="py-2 pr-3 text-right font-medium">Applied</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 text-right font-medium">Age</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.applications.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-3 font-medium text-foreground">{a.customer_name}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{a.bank_name}{a.product_name ? ` · ${a.product_name}` : ''}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtINR(a.applied_amount)}</td>
                        <td className="py-2 pr-3"><Badge variant="outline" className="text-[10px]">{a.application_status}</Badge></td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{a.pending_days}d</td>
                        <td className="py-2 text-right">
                          <Link href={`/crm/leads/${a.lead_id}`} className="inline-flex items-center text-[11px] font-medium text-[#16875D] dark:text-[#2DBF91] hover:underline">
                            Open <ArrowRight className="ml-1 h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Customer</th>
                      <th className="py-2 pr-3 font-medium">Loan</th>
                      <th className="py-2 pr-3 text-right font-medium">Amount</th>
                      <th className="py-2 pr-3 font-medium">Priority</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Follow-up</th>
                      <th className="py-2 text-right font-medium">Open</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.leads.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-foreground">{l.customer_name}</div>
                          {l.city ? <div className="text-[10px] text-muted-foreground">{l.city}</div> : null}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">{l.loan_category}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtINR(l.required_loan_amount)}</td>
                        <td className="py-2 pr-3"><Badge variant="outline" className="text-[10px]">{l.priority}</Badge></td>
                        <td className="py-2 pr-3 text-muted-foreground">{l.status}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-muted-foreground">{l.next_follow_up_date || '—'}</td>
                        <td className="py-2 text-right">
                          <Link href={`/crm/leads/${l.id}`} className="inline-flex items-center text-[11px] font-medium text-[#16875D] dark:text-[#2DBF91] hover:underline">
                            View <ArrowRight className="ml-1 h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
