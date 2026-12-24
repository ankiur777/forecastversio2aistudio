'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  CircleHelp,
  ExternalLink,
  FileText,
  Gauge,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { FreshnessBadge } from '@/components/freshness-badge';
import { formatRateDisplay, safeExternalUrl } from '@/lib/bank-verification';
import type { CustomerProfile, ForecastResult, LenderRecommendation } from '@/lib/types';
import { calcEmi } from '@/lib/forecasting';
import { AiForecastExplain } from '@/components/ai/ai-forecast-explain';

const STATUS_STYLE: Record<LenderRecommendation['eligibility'], string> = {
  'Strong Policy Match': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Potential Policy Match': 'bg-amber-100 text-amber-800 border-amber-200',
  'Manual Verification Required': 'bg-sky-100 text-sky-800 border-sky-200',
  'Not Eligible': 'bg-red-100 text-red-800 border-red-200',
};

function scoreColor(score: number) {
  if (score >= 75) return 'bg-[#16875D]';
  if (score >= 55) return 'bg-amber-500';
  return 'bg-red-500';
}

function inr(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

function SummaryItem({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-bold text-foreground">{value}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function FullAnalysis({ rec }: { rec: LenderRecommendation }) {
  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-2 text-sm font-semibold">Eligibility Check Results</h4>
        <div className="space-y-1.5">
          {rec.checks.map(c => (
            <div key={c.criterion} className="flex items-start gap-2 rounded-md border p-2 text-sm">
              {c.status === 'pass' ? (
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
              ) : c.status === 'fail' ? (
                <Ban className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              )}
              <div>
                <span className="font-medium">{c.criterion}</span> — <span className="text-muted-foreground">{c.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h4 className="mb-2 text-sm font-semibold">Score Breakdown (out of 100 per criterion)</h4>
        <div className="space-y-2">
          {rec.score_breakdown.map(b => (
            <div key={b.label} className="flex items-center gap-3 text-sm">
              <span className="w-56 shrink-0 text-muted-foreground">{b.label}</span>
              <Progress value={b.score} className="h-2 flex-1" />
              <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">{Math.round(b.score)} × {Math.round(b.weight * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="text-xs text-muted-foreground">
        Suitability score reflects how well the customer profile fits this lender&apos;s published
        policy. It is NOT a probability of approval.
      </div>
    </div>
  );
}

export function ForecastResults({
  result,
  profile,
  onBack,
  saveError,
}: {
  result: ForecastResult;
  profile: CustomerProfile;
  onBack: () => void;
  onNew: () => void;
  saveError?: string | null;
}) {
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(
    () => (showAll ? result.recommendations : result.recommendations.slice(0, 10)),
    [result.recommendations, showAll]
  );

  const compareList = result.recommendations.filter(r => selected.has(r.lender.id));
  const s = result.summary;

  function toggleCompare(id: string) {
    setSelected(prev => {
      const nextSet = new Set(prev);
      if (nextSet.has(id)) nextSet.delete(id);
      else if (nextSet.size < 3) nextSet.add(id);
      return nextSet;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Forecast Results — {profile.customer_name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {profile.loan_type} · {inr(profile.required_amount)} · {profile.tenure_months} months · CIBIL {profile.cibil_score}
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Edit Profile
        </Button>
      </div>

      {saveError ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-3 text-sm text-amber-800">{saveError}</CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Customer Financial Summary
          </CardTitle>
          <CardDescription>
            All figures are estimates based on the details entered and the assumptions listed below.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryItem label="Monthly Income" value={inr(s.monthly_income)} />
            <SummaryItem label="Existing EMI" value={inr(s.existing_emi)} />
            <SummaryItem
              label="FOIR (projected)"
              value={`${s.foir_projected}%`}
              hint={`Current: ${s.foir_current}%`}
            />
            <SummaryItem label="Repayment Capacity" value={`${inr(s.repayment_capacity_monthly)}/mo`} hint="After living-cost reserve" />
            <SummaryItem label="EMI at Required Amount" value={`${inr(s.estimated_emi_at_required)}/mo`} hint="At 12.5% indicative" />
            <SummaryItem label="Max Affordable Loan" value={inr(s.max_affordable_loan)} />
          </div>
          {s.ltv_pct != null ? (
            <div className="rounded-lg border p-3 text-sm">
              <span className="font-medium">Requested Loan-to-Value:</span> {s.ltv_pct}% of the declared property value
            </div>
          ) : null}
          <Collapsible>
            <CollapsibleTrigger className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Show calculation assumptions
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="mt-2 list-disc space-y-1 rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
                {result.assumptions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
      </Card>

      <Card className="border-sky-200 bg-sky-50">
        <CardContent className="flex items-start gap-3 py-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
          <p className="text-sm text-sky-900">{result.approval_probability_note}</p>
        </CardContent>
      </Card>

      <AiForecastExplain profile={profile} />

      {compareList.length >= 2 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Scale className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Lender Comparison</CardTitle>
            <CardDescription>Side-by-side view of your selected lenders</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  {compareList.map(r => <TableHead key={r.lender.id}>{r.lender.brand_name || r.lender.legal_name}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[
                  { label: 'Suitability Score', get: (r: LenderRecommendation) => `${r.suitability_score}/100` },
                  { label: 'Eligibility', get: (r: LenderRecommendation) => r.eligibility },
                  { label: 'Estimated Rate', get: (r: LenderRecommendation) => `${r.estimated_rate}% p.a.` },
                  { label: 'Estimated EMI', get: (r: LenderRecommendation) => `${inr(r.estimated_emi)}/mo` },
                  { label: 'Max Potential Loan', get: (r: LenderRecommendation) => inr(r.max_eligible_amount) },
                  { label: 'Processing Fee', get: (r: LenderRecommendation) => r.product.processing_fee_pct != null ? `${r.product.processing_fee_pct}%` : 'Not Disclosed' },
                  { label: 'Policy Verified', get: (r: LenderRecommendation) => r.product.last_verified_at || 'Needs Verification' },
                ].map(row => (
                  <TableRow key={row.label}>
                    <TableCell className="font-medium">{row.label}</TableCell>
                    {compareList.map(r => <TableCell key={r.lender.id}>{row.get(r)}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Recommended Lenders ({result.recommendations.length})</h2>
          {result.rejected_count > 0 ? (
            <Badge variant="outline" className="border-red-200 text-red-700">
              {result.rejected_count} products did not match published criteria
            </Badge>
          ) : null}
        </div>

        {result.recommendations.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
              <p className="font-medium text-foreground">No eligible lenders found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                No active lender currently offers {profile.loan_type} matching this profile. Try a
                different amount, tenure, or loan category.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Rank</TableHead>
                  <TableHead>Lender</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Eligibility</TableHead>
                  <TableHead>Rate</TableHead>
                  <TableHead>Est. EMI</TableHead>
                  <TableHead>Max Loan</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>Apply</TableHead>
                  <TableHead>Compare</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((rec, idx) => (
                  <TableRow key={rec.lender.id + rec.product.id} className="hover:bg-accent/50/60">
                    <TableCell className="font-bold text-slate-400">#{idx + 1}</TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{rec.lender.brand_name || rec.lender.legal_name}</div>
                      <div className="text-xs text-muted-foreground">{rec.lender.category}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="w-8 font-semibold">{rec.suitability_score}</span>
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full ${scoreColor(rec.suitability_score)}`} style={{ width: `${rec.suitability_score}%` }} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={STATUS_STYLE[rec.eligibility]}>{rec.eligibility}</Badge>
                    </TableCell>
                    <TableCell>
                      {formatRateDisplay(rec.product.interest_min, rec.product.interest_max)}
                    </TableCell>
                    <TableCell>{inr(rec.estimated_emi)}/mo</TableCell>
                    <TableCell>{inr(rec.max_eligible_amount)}</TableCell>
                    <TableCell>{rec.product.processing_fee_pct != null ? `${rec.product.processing_fee_pct}%` : '—'}</TableCell>
                    <TableCell>
                      {safeExternalUrl(rec.product.official_application_url) ? (
                        <Button asChild size="sm" variant="outline" className="h-8">
                          <a href={safeExternalUrl(rec.product.official_application_url)!} target="_blank" rel="noopener noreferrer">
                            Apply <ExternalLink className="ml-1 h-3 w-3" />
                          </a>
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Link unavailable</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Compare ${rec.lender.brand_name}`}
                        checked={selected.has(rec.lender.id)}
                        onChange={() => toggleCompare(rec.lender.id)}
                        className="h-4 w-4 rounded border-input"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {result.recommendations.length > 10 ? (
              <div className="border-t p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => setShowAll(v => !v)}>
                  {showAll ? 'Show top 10 only' : `View all ${result.recommendations.length} results`}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {result.recommendations.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map(rec => (
            <Card key={rec.lender.id + '-card'} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{rec.lender.brand_name || rec.lender.legal_name}</CardTitle>
                    <CardDescription>
                      {rec.product.product_name} · {rec.lender.category}
                      {rec.lender.rbi_status ? ` · ${rec.lender.rbi_status}` : ''}
                    </CardDescription>
                  </div>
                  <div className="text-right">
                    <div className={`text-2xl font-bold ${rec.suitability_score >= 60 ? 'text-[#16875D] dark:text-[#2DBF91]' : 'text-amber-600'}`}>
                      {rec.suitability_score}
                    </div>
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Suitability</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Badge variant="outline" className={STATUS_STYLE[rec.eligibility]}>{rec.eligibility}</Badge>
                  <Badge variant="secondary">{rec.estimated_rate}% p.a. est.</Badge>
                  <Badge variant="secondary">{inr(rec.estimated_emi)}/mo EMI</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-md bg-muted/40 p-2">
                    <span className="block text-xs text-muted-foreground">Amount compatibility</span>
                    {rec.required_amount_fits
                      ? `Required amount fits (max ${inr(rec.max_eligible_amount)})`
                      : 'Required amount outside policy range'}
                  </div>
                  <div className="rounded-md bg-muted/40 p-2">
                    <span className="mb-1 block text-xs text-muted-foreground">Policy verified</span>
                    <FreshnessBadge compact lastVerifiedAt={rec.product.last_verified_at} />
                  </div>
                </div>

                {rec.reasons.length > 0 ? (
                  <div>
                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#16875D] dark:text-[#2DBF91]">Reasons for recommendation</h4>
                    <ul className="list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
                      {rec.reasons.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                ) : null}

                {rec.risks.length > 0 ? (
                  <div>
                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Potential rejection risks</h4>
                    <ul className="list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
                      {rec.risks.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                ) : null}

                {rec.missing_info.length > 0 ? (
                  <div>
                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-sky-700">Missing information</h4>
                    <ul className="list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
                      {rec.missing_info.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                ) : null}

                <Collapsible>
                  <CollapsibleTrigger className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                    <FileText className="h-4 w-4" /> Required documents
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <ul className="list-disc space-y-0.5 pl-4 pt-1 text-sm text-muted-foreground">
                      {rec.documents.map((d, i) => <li key={i}>{d}</li>)}
                    </ul>
                  </CollapsibleContent>
                </Collapsible>

                <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline">View Full Analysis</Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>{rec.lender.brand_name || rec.lender.legal_name} — Full Analysis</DialogTitle>
                        <DialogDescription>
                          {rec.product.product_name} · Eligibility checks and suitability score breakdown
                        </DialogDescription>
                      </DialogHeader>
                      <FullAnalysis rec={rec} />
                    </DialogContent>
                  </Dialog>
                  {safeExternalUrl(rec.product.official_application_url) ? (
                    <>
                      <Button asChild size="sm" variant="ghost">
                        <a
                          href={safeExternalUrl(rec.lender.website) || safeExternalUrl(rec.product.official_application_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Official Website
                        </a>
                      </Button>
                      <Button asChild size="sm" className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
                        <a
                          href={safeExternalUrl(rec.product.official_application_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Apply Now
                        </a>
                      </Button>
                    </>
                  ) : (
                    <Badge variant="outline" className="self-center">Application link unavailable</Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Estimated EMI shown for {inr(Math.min(profile.required_amount, rec.max_eligible_amount || profile.required_amount))} over {profile.tenure_months} months at {rec.estimated_rate}% (calculated estimate).
                  {rec.product.verification_status === 'Verified'
                    ? ' Rate and fee data verified against the official source.'
                    : ' Rate and fee data needs verification against the official source.'}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="border-border bg-muted/40">
        <CardContent className="flex items-start gap-3 py-4">
          <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
          <p className="text-xs text-slate-600">
            Vidhata Finance is a Direct Selling Agent. Suitability scores describe policy fit, not
            approval chances. Estimated EMIs use the standard reducing-balance formula. For
            example, a ₹1,00,000 loan at 11% for 36 months costs{' '}
            {inr(Math.round(calcEmi(100000, 11, 36)))} per month.
            Final terms are decided by the lender.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
