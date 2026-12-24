'use client';

import { useState } from 'react';
import { BarChart3, Loader2, Sparkles, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';
import type { BusinessSummaryResult, SalesAnalysisResult } from '@/lib/ai-types';
import type { DatePreset } from '@/lib/analytics-types';

const fmtINR = (n: number) =>
  Number.isFinite(n) ? `₹${Math.round(n).toLocaleString('en-IN')}` : '₹0';

export function AiReportsPanel({
  preset = 'month',
  from,
  to,
  bank,
  employee,
  category,
}: {
  preset?: DatePreset;
  from?: string;
  to?: string;
  bank?: string;
  employee?: string;
  category?: string;
}) {
  const { apiFetch } = useAuth();
  const [busy, setBusy] = useState<'business' | 'sales' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [business, setBusiness] = useState<BusinessSummaryResult | null>(null);
  const [sales, setSales] = useState<SalesAnalysisResult | null>(null);

  async function run(action: 'business' | 'sales') {
    setBusy(action);
    setError(null);
    try {
      const res = await apiFetch('/api/ai/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          preset,
          from: preset === 'custom' ? from : undefined,
          to: preset === 'custom' ? to : undefined,
          bank: bank && bank !== 'All' ? bank : undefined,
          employee: employee && employee !== 'All' ? employee : undefined,
          category: category && category !== 'All' ? category : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not generate AI analytics summary.');
        return;
      }
      if (action === 'business') setBusiness(json as BusinessSummaryResult);
      else setSales(json as SalesAnalysisResult);
    } catch {
      setError('Network error running AI analytics summary.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
              AI Business &amp; Sales Insights
            </CardTitle>
            <CardDescription className="text-xs">
              Generated strictly from live Reports &amp; Analytics records within your role permissions.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run('business')}>
              {busy === 'business' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Business Summary
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run('sales')}>
              {busy === 'sales' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Users className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Sales Analysis
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        {!business && !sales && !error ? (
          <p className="text-xs text-muted-foreground">
            Click <strong>Business Summary</strong> or <strong>Sales Analysis</strong> to summarize the currently selected date range and filters on demand.
          </p>
        ) : null}

        {business ? (
          <div className="space-y-3 rounded-lg border border-border bg-background p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-foreground">Business Performance Summary</div>
              <Badge variant="outline" className="font-mono text-[10px]">{business.range_label}{business.cached ? ' · cached' : ''}</Badge>
            </div>
            <p className="text-foreground leading-relaxed">{business.executive_summary}</p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Leads &amp; Conversions</div><p className="mt-1 text-foreground">{business.highlights.leads_and_conversions}</p></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Applications &amp; Disbursements</div><p className="mt-1 text-foreground">{business.highlights.applications_and_disbursements}</p></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Revenue &amp; Commissions</div><p className="mt-1 text-foreground">{business.highlights.revenue_and_commissions}</p></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Pending Applications</div><p className="mt-1 text-foreground">{business.highlights.pending_applications}</p></div>
              <div className="rounded-md border border-border p-2.5 sm:col-span-2"><div className="text-[10px] text-muted-foreground">Business Growth</div><p className="mt-1 text-foreground">{business.highlights.business_growth}</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="font-semibold text-amber-700 dark:text-amber-300">Important Issues</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {business.important_issues.length > 0 ? business.important_issues.map((i) => <li key={i}>{i}</li>) : <li>No major issues flagged.</li>}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-[#16875D] dark:text-[#2DBF91]">Suggested Actions</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {business.suggested_actions.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </div>
            </div>
          </div>
        ) : null}

        {sales ? (
          <div className="space-y-3 rounded-lg border border-border bg-background p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-foreground">Sales Performance Analysis</div>
              <Badge variant="outline" className="font-mono text-[10px]">{sales.range_label}{sales.cached ? ' · cached' : ''}</Badge>
            </div>
            <p className="text-foreground leading-relaxed">{sales.team_summary}</p>
            {sales.employees.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Employee</th>
                      <th className="py-2 pr-3 text-right font-medium">Leads</th>
                      <th className="py-2 pr-3 text-right font-medium">Conv.</th>
                      <th className="py-2 pr-3 text-right font-medium">Disbursed</th>
                      <th className="py-2 pr-3 text-right font-medium">Target</th>
                      <th className="py-2 pr-3 font-medium">Strength</th>
                      <th className="py-2 font-medium">Focus Area</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sales.employees.map((e) => (
                      <tr key={e.employee_id}>
                        <td className="py-2 pr-3 font-medium text-foreground">
                          <div>{e.employee_name}</div>
                          <div className="text-[10px] text-muted-foreground">{e.followup_efficiency_note}</div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{e.leads_assigned}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{e.lead_conversion_pct}%</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtINR(e.disbursement_amount)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{e.target_achievement_pct !== null ? `${e.target_achievement_pct}%` : '—'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{e.strength}</td>
                        <td className="py-2 text-muted-foreground">{e.improvement_area}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {sales.recommended_coaching_actions.length > 0 ? (
              <div>
                <div className="font-semibold text-[#16875D] dark:text-[#2DBF91]">Recommended Coaching Actions</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                  {sales.recommended_coaching_actions.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
