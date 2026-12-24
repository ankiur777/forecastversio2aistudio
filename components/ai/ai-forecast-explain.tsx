'use client';

import { useState } from 'react';
import { Landmark, Loader2, Scale, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';
import type { EligibilityAssistantResult, LenderRecommendationsResult } from '@/lib/ai-types';
import type { CustomerProfile } from '@/lib/types';

export function AiForecastExplain({ profile }: { profile: CustomerProfile }) {
  const { user, apiFetch } = useAuth();
  const [busy, setBusy] = useState<'eligibility' | 'lenders' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityAssistantResult | null>(null);
  const [lenders, setLenders] = useState<LenderRecommendationsResult | null>(null);

  if (!user) return null;

  async function run(action: 'eligibility' | 'lenders') {
    setBusy(action);
    setError(null);
    try {
      const res = await apiFetch('/api/ai/eligibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, profile }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not generate AI explanation.');
        return;
      }
      if (action === 'eligibility') setEligibility(json as EligibilityAssistantResult);
      else setLenders(json as LenderRecommendationsResult);
    } catch {
      setError('Network error running AI explanation.');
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
              AI Eligibility &amp; Lender Explanation
            </CardTitle>
            <CardDescription className="text-xs">
              Explains the verified calculations above without altering lender rules or inventing approval probabilities.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run('eligibility')}>
              {busy === 'eligibility' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Scale className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Explain Eligibility
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run('lenders')}>
              {busy === 'lenders' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Landmark className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Explain Lender Matches
            </Button>
          </div>
        </div>
      </CardHeader>
      {error || eligibility || lenders ? (
        <CardContent className="space-y-3 text-xs">
          {error ? <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">{error}</div> : null}
          {eligibility ? (
            <div className="space-y-1.5 rounded-lg border border-border bg-background p-3">
              <p><strong>Income Assessment:</strong> {eligibility.income_assessment}</p>
              <p><strong>EMI &amp; FOIR:</strong> {eligibility.emi_and_foir_note}</p>
              <p><strong>Eligible Amount:</strong> {eligibility.eligible_amount_summary}</p>
              {eligibility.potential_issues.length > 0 ? (
                <ul className="list-disc pl-4 text-muted-foreground">{eligibility.potential_issues.map((i) => <li key={i}>{i}</li>)}</ul>
              ) : null}
              <p className="text-[11px] text-muted-foreground">{eligibility.disclaimer}</p>
            </div>
          ) : null}
          {lenders ? (
            <div className="space-y-2 rounded-lg border border-border bg-background p-3">
              <p className="text-foreground">{lenders.summary}</p>
              {lenders.recommendations.slice(0, 5).map((r) => (
                <div key={`${r.lender_name}-${r.product_name}`} className="flex flex-wrap items-start justify-between gap-2 border-t border-border pt-2">
                  <div>
                    <div className="font-semibold text-foreground">{r.lender_name} · {r.product_name}</div>
                    <p className="text-muted-foreground">{r.why_matches}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{r.interest_rate_display}</Badge>
                </div>
              ))}
              {lenders.unavailable_data_notes.length > 0 ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">{lenders.unavailable_data_notes[0]}</p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
