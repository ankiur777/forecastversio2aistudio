'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Landmark,
  Loader2,
  Mail,
  MessageSquare,
  Scale,
  Sparkles,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/lib/auth-context';
import {
  FOLLOW_UP_SCENARIO_LABELS,
  type EligibilityAssistantResult,
  type EnquirySummaryResult,
  type FollowUpChannel,
  type FollowUpDraftResult,
  type FollowUpScenario,
  type LeadPriorityItem,
  type LenderRecommendationsResult,
} from '@/lib/ai-types';

const fmtINR = (n: number | null | undefined) =>
  n !== null && n !== undefined && Number.isFinite(Number(n))
    ? `₹${Math.round(Number(n)).toLocaleString('en-IN')}`
    : '—';

const PRIORITY_BADGE: Record<string, string> = {
  Hot: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300',
  Warm: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300',
  Cold: 'bg-muted text-slate-700 border-border dark:bg-slate-800 dark:text-slate-300',
};

export function AiLeadActions({ leadId, customerName }: { leadId: string; customerName?: string }) {
  const { apiFetch } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [priority, setPriority] = useState<LeadPriorityItem | null>(null);
  const [summary, setSummary] = useState<EnquirySummaryResult | null>(null);

  const [channel, setChannel] = useState<FollowUpChannel>('whatsapp');
  const [scenario, setScenario] = useState<FollowUpScenario>('general_followup');
  const [extraNote, setExtraNote] = useState('');
  const [draft, setDraft] = useState<FollowUpDraftResult | null>(null);
  const [editedSubject, setEditedSubject] = useState('');
  const [editedMessage, setEditedMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const [existingEmi, setExistingEmi] = useState('0');
  const [tenureMonths, setTenureMonths] = useState('60');
  const [propertyValue, setPropertyValue] = useState('');
  const [eligibility, setEligibility] = useState<EligibilityAssistantResult | null>(null);
  const [lenders, setLenders] = useState<LenderRecommendationsResult | null>(null);

  async function callApi<T>(url: string, key: string, body: Record<string, unknown>, onSuccess: (data: T) => void) {
    setBusy(key);
    setError(null);
    try {
      const res = await apiFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'AI request failed. Please try again.');
        return;
      }
      onSuccess(json as T);
    } catch {
      setError('Network error calling AI service.');
    } finally {
      setBusy(null);
    }
  }

  function handlePriority() {
    callApi<{ items: LeadPriorityItem[] }>('/api/ai/leads', 'priority', { action: 'prioritize', lead_id: leadId }, (data) => {
      setPriority(data.items?.[0] || null);
    });
  }

  function handleSummarize() {
    callApi<EnquirySummaryResult>('/api/ai/leads', 'summary', { action: 'summarize', lead_id: leadId }, setSummary);
  }

  function handleDraft() {
    callApi<FollowUpDraftResult>(
      '/api/ai/leads',
      'followup',
      { action: 'followup', lead_id: leadId, channel, scenario, extra_note: extraNote },
      (data) => {
        setDraft(data);
        setEditedSubject(data.subject || '');
        setEditedMessage(data.message || '');
        setCopied(false);
      }
    );
  }

  function buildOverrides() {
    return {
      existing_emi: Math.max(0, Number(existingEmi) || 0),
      tenure_months: Math.max(6, Number(tenureMonths) || 60),
      ...(propertyValue && Number(propertyValue) > 0 ? { property_market_value: Number(propertyValue) } : {}),
    };
  }

  function handleEligibility() {
    callApi<EligibilityAssistantResult>(
      '/api/ai/eligibility',
      'eligibility',
      { action: 'eligibility', lead_id: leadId, overrides: buildOverrides() },
      setEligibility
    );
  }

  function handleLenders() {
    callApi<LenderRecommendationsResult>(
      '/api/ai/eligibility',
      'lenders',
      { action: 'lenders', lead_id: leadId, overrides: buildOverrides() },
      setLenders
    );
  }

  async function copyMessage() {
    const full = channel === 'email' && editedSubject ? `Subject: ${editedSubject}\n\n${editedMessage}` : editedMessage;
    try {
      await navigator.clipboard.writeText(full);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to clipboard.');
    }
  }

  return (
    <div className="space-y-4">
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
            AI Copilot {customerName ? `— ${customerName}` : ''}
          </CardTitle>
          <CardDescription className="text-xs">
            On-demand AI assistance grounded strictly in existing CRM records and verified forecasting formulas. Review all outputs before acting.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={handlePriority}>
              {busy === 'priority' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Target className="mr-1.5 h-3.5 w-3.5 text-red-600" />}
              Lead Priority
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={handleSummarize}>
              {busy === 'summary' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileText className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Summarize Enquiry
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={handleEligibility}>
              {busy === 'eligibility' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Scale className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
              Eligibility Check
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={handleLenders}>
              {busy === 'lenders' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Landmark className="mr-1.5 h-3.5 w-3.5 text-[#0B3D2E] dark:text-[#E5F7F0] dark:text-slate-300" />}
              Explain Lender Matches
            </Button>
          </div>

          <div className="grid gap-2 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-3">
            <div>
              <Label className="text-[11px]">Existing EMI (INR/mo)</Label>
              <Input type="number" min={0} value={existingEmi} onChange={(e) => setExistingEmi(e.target.value)} className="mt-1 h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-[11px]">Tenure (months)</Label>
              <Input type="number" min={6} max={360} value={tenureMonths} onChange={(e) => setTenureMonths(e.target.value)} className="mt-1 h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-[11px]">Property Value (secured only)</Label>
              <Input type="number" min={0} value={propertyValue} onChange={(e) => setPropertyValue(e.target.value)} placeholder="Optional INR" className="mt-1 h-8 text-xs font-mono" />
            </div>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {priority ? (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">AI Lead Priority</CardTitle>
              <Badge variant="outline" className={PRIORITY_BADGE[priority.ai_priority] || ''}>
                {priority.ai_priority} · {priority.score}/100
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <p className="text-foreground"><strong>Reason:</strong> {priority.reason}</p>
            <p className="text-muted-foreground"><strong>Next Action:</strong> {priority.recommended_next_action}</p>
            <div className="flex flex-wrap gap-1.5">
              {priority.signals.map((sig) => (
                <Badge key={sig} variant="secondary" className="text-[10px] font-normal">{sig}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {summary ? (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Customer Enquiry Summary</CardTitle>
              <span className="text-[10px] text-muted-foreground">
                {summary.interaction_counts.calls} calls · {summary.interaction_counts.notes} notes · {summary.interaction_counts.documents} docs
                {summary.cached ? ' · cached' : ''}
              </span>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
            <div><div className="text-muted-foreground">Requirement</div><p className="mt-0.5 font-medium text-foreground">{summary.customer_requirement}</p></div>
            <div><div className="text-muted-foreground">Loan Type &amp; Amount</div><p className="mt-0.5 font-medium text-foreground">{summary.loan_type_and_amount}</p></div>
            <div><div className="text-muted-foreground">Customer Interest</div><p className="mt-0.5 text-foreground">{summary.customer_interest}</p></div>
            <div><div className="text-muted-foreground">Next Action</div><p className="mt-0.5 font-medium text-[#16875D] dark:text-[#2DBF91]">{summary.next_action}</p></div>
            <div>
              <div className="text-muted-foreground">Key Concerns</div>
              {summary.key_concerns.length > 0 ? (
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-foreground">{summary.key_concerns.map((c) => <li key={c}>{c}</li>)}</ul>
              ) : <p className="mt-0.5 text-muted-foreground">None recorded.</p>}
            </div>
            <div>
              <div className="text-muted-foreground">Missing Information</div>
              {summary.missing_information.length > 0 ? (
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-amber-700 dark:text-amber-300">{summary.missing_information.map((m) => <li key={m}>{m}</li>)}</ul>
              ) : <p className="mt-0.5 text-muted-foreground">No obvious gaps noted.</p>}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <MessageSquare className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
            Follow-Up Message Generator
          </CardTitle>
          <CardDescription className="text-xs">
            Drafts only — review, edit, and copy before sending manually. Nothing is ever sent automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">Channel</Label>
              <Select value={channel} onValueChange={(v) => setChannel(v as FollowUpChannel)}>
                <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Scenario</Label>
              <Select value={scenario} onValueChange={(v) => setScenario(v as FollowUpScenario)}>
                <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(FOLLOW_UP_SCENARIO_LABELS).map(([k, lbl]) => (
                    <SelectItem key={k} value={k}>{lbl}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Optional Instruction</Label>
              <Input value={extraNote} onChange={(e) => setExtraNote(e.target.value)} placeholder="e.g., Mention tomorrow 11am callback" className="mt-1 h-9 text-xs" />
            </div>
          </div>

          <Button size="sm" disabled={busy !== null} onClick={handleDraft} className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]">
            {busy === 'followup' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : channel === 'email' ? <Mail className="mr-1.5 h-3.5 w-3.5" /> : <MessageSquare className="mr-1.5 h-3.5 w-3.5" />}
            Generate {channel.toUpperCase()} Draft
          </Button>

          {draft ? (
            <div className="space-y-2.5 rounded-lg border border-border bg-background p-3">
              {channel === 'email' ? (
                <div>
                  <Label className="text-[11px]">Subject (Editable)</Label>
                  <Input value={editedSubject} onChange={(e) => setEditedSubject(e.target.value)} className="mt-1 h-8 text-xs" />
                </div>
              ) : null}
              <div>
                <Label className="text-[11px]">Message Draft (Editable)</Label>
                <Textarea rows={5} value={editedMessage} onChange={(e) => setEditedMessage(e.target.value)} className="mt-1 text-xs leading-relaxed" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {draft.notes.join(' · ') || 'Verify details before sending to customer.'}
                </span>
                <Button size="sm" variant="outline" onClick={copyMessage}>
                  {copied ? <Check className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Message'}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {eligibility ? (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Loan Eligibility Assistant (Verified Formulas)</CardTitle>
            <CardDescription className="text-[11px]">{eligibility.disclaimer}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Monthly Income</div><div className="font-mono font-bold">{fmtINR(eligibility.metrics.monthly_income)}</div></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Existing EMI</div><div className="font-mono font-bold">{fmtINR(eligibility.metrics.existing_emi)}</div></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">FOIR (Current / Proj.)</div><div className="font-mono font-bold">{eligibility.metrics.foir_current_pct}% / {eligibility.metrics.foir_projected_pct}%</div></div>
              <div className="rounded-md border border-border p-2.5"><div className="text-[10px] text-muted-foreground">Est. Max Loan</div><div className="font-mono font-bold text-[#16875D] dark:text-[#2DBF91]">{fmtINR(eligibility.metrics.max_affordable_loan)}</div></div>
            </div>
            <p><strong>Income Assessment:</strong> {eligibility.income_assessment}</p>
            <p><strong>EMI &amp; FOIR:</strong> {eligibility.emi_and_foir_note}</p>
            <p><strong>Eligible Amount:</strong> {eligibility.eligible_amount_summary}</p>
            {eligibility.missing_documents.length > 0 ? (
              <div><strong>Missing Documents:</strong> {eligibility.missing_documents.join(', ')}</div>
            ) : null}
            {eligibility.missing_data_fields.length > 0 ? (
              <div className="text-amber-700 dark:text-amber-300"><strong>Missing Data Inputs:</strong> {eligibility.missing_data_fields.join('; ')}</div>
            ) : null}
            {eligibility.potential_issues.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">{eligibility.potential_issues.map((i) => <li key={i}>{i}</li>)}</ul>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {lenders ? (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">AI Lender Recommendations Explanation</CardTitle>
            <CardDescription className="text-[11px]">{lenders.disclaimer}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="text-foreground">{lenders.summary}</p>
            {lenders.recommendations.map((rec) => (
              <div key={`${rec.lender_name}-${rec.product_name}`} className="rounded-lg border border-border p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-foreground">{rec.lender_name} · {rec.product_name}</div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">{rec.eligibility_status}</Badge>
                    <Badge variant="secondary" className="font-mono text-[10px]">Score {rec.suitability_score}/100</Badge>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Rate: <strong className="text-foreground">{rec.interest_rate_display}</strong> · Fee: <strong className="text-foreground">{rec.processing_fee_display}</strong> · Max Eligible: <strong className="font-mono text-foreground">{fmtINR(rec.max_eligible_amount)}</strong>
                </div>
                <p className="text-foreground">{rec.why_matches}</p>
                {rec.missing_requirements.length > 0 ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">Missing: {rec.missing_requirements.join('; ')}</p>
                ) : null}
                {rec.outdated_or_unavailable_note ? (
                  <p className="text-[11px] text-muted-foreground">Note: {rec.outdated_or_unavailable_note}</p>
                ) : null}
              </div>
            ))}
            {lenders.alternative_lenders.length > 0 ? (
              <div className="rounded-md border border-border bg-muted/20 p-2.5">
                <div className="font-semibold text-foreground">Alternative Lenders</div>
                <ul className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                  {lenders.alternative_lenders.map((a) => (
                    <li key={`${a.lender_name}-${a.product_name}`}><strong>{a.lender_name}</strong> ({a.product_name}): {a.reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
