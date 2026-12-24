'use client';

import Link from 'next/link';
import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_PLAN_DEFINITIONS } from '@/lib/saas-types';

const BUSINESS_TYPES = ['Individual DSA', 'DSA Agency', 'Master DSA', 'Sub-DSA Network', 'Loan Consultant', 'Multi-Branch Agency'];

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setSession } = useAuth();
  const initialPlan = params.get('plan') || 'professional';
  const validPlan = DEFAULT_PLAN_DEFINITIONS.some((p) => p.slug === initialPlan) ? initialPlan : 'professional';

  const [agencyName, setAgencyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [businessType, setBusinessType] = useState('DSA Agency');
  const [planSlug, setPlanSlug] = useState(validPlan);
  const [referralCode, setReferralCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (!acceptedTerms) { setError('Please accept the Terms of Service and Privacy Policy to continue.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters long.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vidhata-app' }, credentials: 'include',
        body: JSON.stringify({ agency_name: agencyName.trim(), owner_name: ownerName.trim(), email: email.trim().toLowerCase(), mobile: mobile.trim(), business_type: businessType, plan_slug: planSlug, referral_code: referralCode.trim() || undefined, password, accepted_terms: acceptedTerms }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data?.error || 'Could not create your workspace.'); return; }
      if (data.user && data.token) setSession(data.user, data.token);
      router.push(data.redirect_to || '/onboarding');
    } catch { setError('Network error. Please try again.'); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid items-start gap-10 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Start Free Trial</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Launch your agency workspace</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Create your Vidhata Finance workspace in under two minutes and configure teams, loan categories, and lenders inside the guided onboarding flow.</p>
          <ul className="mt-6 space-y-3 text-sm text-foreground">{['14-day configurable trial period', 'Lead CRM & multi-bank loan pipeline', 'AI document extraction & eligibility forecaster', 'Employee Login IDs, targets & attendance', 'Commission reconciliation & 13 live reports'].map((item) => <li key={item} className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16875D] dark:text-[#2DBF91]" /><span>{item}</span></li>)}</ul>
          <p className="mt-8 text-xs text-muted-foreground">Already have an account? <Link href="/login" className="font-semibold text-[#16875D] dark:text-[#2DBF91] hover:underline">Sign in here</Link></p>
        </div>
        <Card className="border-border shadow-sm lg:col-span-3">
          <CardHeader><CardTitle className="text-xl">Create Agency Account</CardTitle><CardDescription>All fields marked with * are required to provision your workspace.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="reg-agency">Agency Name *</Label><Input id="reg-agency" required value={agencyName} onChange={(e) => setAgencyName(e.target.value)} placeholder="e.g. Prime Credit Advisors" /></div><div className="space-y-1.5"><Label htmlFor="reg-owner">Owner Full Name *</Label><Input id="reg-owner" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="e.g. Ankit Deshmukh" /></div></div>
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="reg-email">Work Email *</Label><Input id="reg-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@agency.in" /></div><div className="space-y-1.5"><Label htmlFor="reg-mobile">Mobile Number</Label><Input id="reg-mobile" type="tel" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" /></div></div>
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label>Business Type</Label><Select value={businessType} onValueChange={setBusinessType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{BUSINESS_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label>Trial Plan</Label><Select value={planSlug} onValueChange={setPlanSlug}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{DEFAULT_PLAN_DEFINITIONS.map((p) => <SelectItem key={p.slug} value={p.slug}>{p.name}</SelectItem>)}</SelectContent></Select></div></div>
              <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="reg-pw">Password (min 8 chars) *</Label><Input id="reg-pw" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="reg-cpw">Confirm Password *</Label><Input id="reg-cpw" type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div></div>
              <div className="space-y-1.5"><Label htmlFor="reg-ref">Referral / Coupon Code (optional)</Label><Input id="reg-ref" value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} placeholder="Optional code" /></div>
              <div className="flex items-start gap-2.5 pt-1"><Checkbox id="reg-terms" checked={acceptedTerms} onCheckedChange={(v) => setAcceptedTerms(Boolean(v))} /><Label htmlFor="reg-terms" className="text-xs font-normal leading-relaxed text-muted-foreground">I agree to the <Link href="/terms" className="font-medium text-foreground underline underline-offset-2">Terms of Service</Link> and <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">Privacy Policy</Link>.</Label></div>
              {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
              <Button type="submit" disabled={submitting} className="w-full bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]">{submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Create Trial Workspace <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}><RegisterForm /></Suspense>;
}
