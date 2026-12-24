'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';

const STEPS = [
  { id: 1, title: 'Agency Information', subtitle: 'Confirm your agency city, state, and business profile.' },
  { id: 2, title: 'Business Configuration', subtitle: 'Add optional GST details for billing and invoices.' },
  { id: 3, title: 'Employees & Teams', subtitle: 'Create unique Login IDs for loan officers and managers.' },
  { id: 4, title: 'Loan Products', subtitle: 'Review supported loan categories for eligibility matching.' },
  { id: 5, title: 'Banks & NBFCs', subtitle: 'Verify lender policies and official product links.' },
  { id: 6, title: 'Import Existing Leads', subtitle: 'Bring active borrower enquiries into your CRM pipeline.' },
  { id: 7, title: 'Ready to Launch', subtitle: 'Start working inside your Vidhata Finance workspace.' },
];
const LOAN_CATEGORIES = ['Home Loan', 'Personal Loan', 'Business Loan', 'Loan Against Property', 'Mortgage Loan'];

function OnboardingContent() {
  const router = useRouter();
  const { apiFetch } = useAuth();
  const [step, setStep] = useState(1);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [gstin, setGstin] = useState('');
  const [businessType, setBusinessType] = useState('DSA Agency');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/onboarding').then((res) => res.json()).then((data) => {
      if (!active) return;
      const ag = data?.agency;
      if (ag) { setCity(ag.city || ''); setStateName(ag.state || ''); setGstin(ag.gstin || ''); setBusinessType(ag.business_type || 'DSA Agency'); if (ag.onboarding_step >= 1 && ag.onboarding_step <= 7) setStep(ag.onboarding_step); }
    }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [apiFetch]);

  async function saveProgress(nextStep: number, completed = false) {
    setSaving(true); setError(null);
    try {
      const res = await apiFetch('/api/onboarding', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ city, state: stateName, gstin, business_type: businessType, onboarding_step: nextStep, onboarding_completed: completed }) });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d?.error || 'Could not save onboarding step.'); return; }
      if (completed) router.push('/dashboard'); else setStep(nextStep);
    } catch { setError('Network error while saving progress.'); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  const current = STEPS[step - 1] || STEPS[0];
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Workspace Onboarding</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Step {step} of {STEPS.length}: {current.title}</h1></div>
        <Button variant="ghost" size="sm" onClick={() => saveProgress(7, true)} disabled={saving}>Skip setup & open CRM</Button>
      </div>
      <Progress value={Math.round((step / STEPS.length) * 100)} className="h-2" />
      <div className="grid grid-cols-7 gap-1.5">{STEPS.map((s) => <button key={s.id} type="button" onClick={() => setStep(s.id)} className={`h-2 rounded-full transition-colors ${s.id <= step ? 'bg-[#0B3D2E]' : 'bg-muted hover:bg-muted-foreground/30'}`} aria-label={`Jump to step ${s.id}: ${s.title}`} />)}</div>
      <Card className="border-border">
        <CardHeader><CardTitle>{current.title}</CardTitle><CardDescription>{current.subtitle}</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          {step === 1 ? <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="ob-city">City</Label><Input id="ob-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune" /></div><div className="space-y-1.5"><Label htmlFor="ob-state">State</Label><Input id="ob-state" value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="e.g. Maharashtra" /></div></div> : null}
          {step === 2 ? <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="ob-type">Business Type</Label><Input id="ob-type" value={businessType} onChange={(e) => setBusinessType(e.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="ob-gst">GSTIN (optional)</Label><Input id="ob-gst" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))} placeholder="27ABCDE1234F1Z5" /></div></div> : null}
          {step === 3 ? <div className="space-y-3 text-sm text-muted-foreground"><p>Provision individual accounts for sales officers, relationship managers, and team leads—never share a single login across your staff.</p><Button asChild variant="outline" size="sm"><Link href="/employees">Open Employee Management</Link></Button></div> : null}
          {step === 4 ? <div className="space-y-3"><p className="text-sm text-muted-foreground">Your workspace comes pre-configured with document checklists and eligibility rules for all major Indian retail & SME loan categories:</p><div className="grid gap-2 sm:grid-cols-2">{LOAN_CATEGORIES.map((cat) => <div key={cat} className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"><Check className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /><span>{cat}</span></div>)}</div></div> : null}
          {step === 5 ? <div className="space-y-3 text-sm text-muted-foreground"><p>Inspect active lender policies, CIBIL conditions, processing fees, and verified official product links inside the Banks & NBFCs module.</p><Button asChild variant="outline" size="sm"><Link href="/lenders">Open Banks & NBFCs</Link></Button></div> : null}
          {step === 6 ? <div className="space-y-3 text-sm text-muted-foreground"><p>Add existing borrower enquiries directly into the CRM pipeline so your team can start logging calls, documents, and follow-ups immediately.</p><Button asChild variant="outline" size="sm"><Link href="/crm/leads">Open Leads & Customers</Link></Button></div> : null}
          {step === 7 ? <div className="rounded-lg border border-[#16A36A]/30 bg-[#16875D]/5 p-6 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-[#16875D] dark:text-[#2DBF91]" /><h3 className="mt-3 text-lg font-semibold text-foreground">Your workspace is ready</h3><p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">You can update agency settings, employees, lenders, and reports at any time from the workspace sidebar.</p></div> : null}
          {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button type="button" variant="outline" disabled={step <= 1 || saving} onClick={() => setStep((s) => Math.max(1, s - 1))}><ArrowLeft className="mr-1.5 h-4 w-4" /> Back</Button>
            {step < STEPS.length ? <Button type="button" disabled={saving} onClick={() => saveProgress(step + 1, false)} className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Save & Continue <ArrowRight className="ml-1.5 h-4 w-4" /></Button> : <Button type="button" disabled={saving} onClick={() => saveProgress(7, true)} className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Launch Dashboard <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function OnboardingPage() {
  return <RequireAuth><OnboardingContent /></RequireAuth>;
}
