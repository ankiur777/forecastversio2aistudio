'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, BadgeCheck, Loader2, SearchCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { ForecastResults } from '@/components/forecast-results';
import { useFormState, validateStep, type FormErrors } from '@/lib/form-state';
import { PRODUCT_OPTIONS, SALARIED_TYPES } from '@/lib/products';
import { useLenderData } from '@/lib/use-lender-data';
import { runForecast } from '@/lib/forecasting';
import { getSupabase } from '@/lib/supabase';
import type { CustomerProfile, ForecastResult, Lender, LoanProduct } from '@/lib/types';

const STEPS = [
  'Basic Details',
  'Loan Requirements',
  'Employment Details',
  'Credit Profile',
  'Property Details',
];

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Chandigarh', 'Other',
];

const EMPLOYMENT_TYPES: CustomerProfile['employment_type'][] = [
  'Salaried', 'Self-Employed Professional', 'Business Owner',
  'Government Employee', 'Private Employee', 'Pensioner',
];

const EMPLOYER_CATEGORIES = [
  'Private Limited Company', 'Public Limited Company', 'Government / PSU',
  'Multinational Corporation', 'Proprietorship / Partnership', 'Others',
];

export default function ForecastPage() {
  const router = useRouter();
  const { profile, set, setProfile, isSecuredProduct, isSalaried } = useFormState();
  const { lenders, products, loading: dataLoading, error: dataError } = useLenderData();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [analysing, setAnalysing] = useState(false);
  const [result, setResult] = useState<ForecastResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const availableProducts = useMemo(() => {
    const names = new Set(products.filter(p => p.is_active).map(p => p.product_name));
    return PRODUCT_OPTIONS.filter(p => names.has(p));
  }, [products]);

  function handleLoanTypeChange(v: string) {
    set('loan_type', v);
    set('secured', isSecuredProductOf(v));
    if (!isSecuredProductOf(v)) setProfile(p => ({ ...p, property: null }));
  }
  function isSecuredProductOf(v: string) {
    return [
      'Home Loan', 'Loan Against Property', 'Cash Credit', 'Overdraft',
      'Commercial Vehicle Loan', 'Used Car Loan', 'New Car Loan', 'Gold Loan', 'Home Loan Top-up',
    ].includes(v);
  }

  function next() {
    const errs = validateStep(step, profile, isSecuredProduct);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setStep(s => Math.min(s + 1, STEPS.length - 1));
  }
  function back() {
    setErrors({});
    setStep(s => Math.max(s - 1, 0));
  }

  async function analyse() {
    const errs = validateStep(4, profile, isSecuredProduct);
    if (!isSecuredProduct) delete errs.property_market_value;
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setAnalysing(true);
    setSaveError(null);
    try {
      const { result: forecast } = runForecast(
        profile,
        lenders as Lender[],
        products as LoanProduct[]
      );
      const supabase = getSupabase();
      let savedId: string | undefined;
      if (supabase) {
        const strong = forecast.recommendations.filter(r => r.eligibility === 'Strong Policy Match').length;
        const potential = forecast.recommendations.filter(r => r.eligibility === 'Potential Policy Match').length;
        const { data, error: insErr } = await supabase
          .from('forecasts')
          .insert({
            customer_name: profile.customer_name,
            customer_age: profile.age,
            mobile: profile.mobile,
            loan_type: profile.loan_type,
            state: profile.state,
            city: profile.city,
            required_amount: profile.required_amount,
            monthly_income: forecast.summary.monthly_income,
            cibil_score: profile.cibil_score,
            result: forecast,
            strong_matches: strong,
            potential_matches: potential,
            manual_review_count: forecast.manual_review_count,
            rejected_count: forecast.rejected_count,
          })
          .select('id')
          .maybeSingle();
        if (!insErr && data) savedId = data.id;
        else if (insErr) setSaveError('Analysis complete, but the forecast could not be saved: ' + insErr.message);
      }
      setResult({ ...forecast, saved_id: savedId });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Analysis failed unexpectedly');
    } finally {
      setAnalysing(false);
    }
  }

  if (result) {
    return (
      <ForecastResults
        result={result}
        profile={profile}
        onBack={() => setResult(null)}
        onNew={() => {
          setResult(null);
          setProfile({ ...profile });
          router.refresh();
          window.location.href = '/forecast';
        }}
        saveError={saveError}
      />
    );
  }

  const err = (k: string) =>
    errors[k] ? <p className="mt-1 text-xs font-medium text-red-600">{errors[k]}</p> : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">New Loan Forecast</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the customer&apos;s details to forecast matching lenders, eligibility and estimated EMIs.
        </p>
      </div>

      {dataError ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{dataError}</CardContent>
        </Card>
      ) : null}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {STEPS.map((label, i) => (
          <button
            key={label}
            onClick={() => i < step && setStep(i)}
            className={`flex min-w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              i === step ? 'bg-primary text-white' : i < step ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${i === step ? 'bg-white/20' : 'bg-black/5'}`}>
              {i + 1}
            </span>
            {label}
          </button>
        ))}
      </div>
      <Progress value={((step + 1) / STEPS.length) * 100} className="h-1.5" />

      <Card className="animate-in-up">
        <CardHeader>
          <CardTitle>{STEPS[step]}</CardTitle>
          {step === 4 && !isSecuredProduct ? (
            <CardDescription>
              Property details apply to secured loans only — {profile.loan_type} is unsecured, so this step can be skipped.
            </CardDescription>
          ) : (
            <CardDescription>Fields marked with * are required</CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <Label htmlFor="name">Customer Name *</Label>
                <Input id="name" value={profile.customer_name} onChange={e => set('customer_name', e.target.value)} placeholder="Full name" />
                {err('customer_name')}
              </div>
              <div>
                <Label htmlFor="age">Age *</Label>
                <Input id="age" type="number" value={profile.age || ''} onChange={e => set('age', Number(e.target.value) || 0)} placeholder="Years" />
                {err('age')}
              </div>
              <div>
                <Label htmlFor="mobile">Mobile Number *</Label>
                <Input id="mobile" inputMode="numeric" maxLength={10} value={profile.mobile} onChange={e => set('mobile', e.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile" />
                {err('mobile')}
              </div>
              <div>
                <Label>State *</Label>
                <Select value={profile.state || undefined} onValueChange={v => set('state', v)}>
                  <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                  <SelectContent>{INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
                {err('state')}
              </div>
              <div>
                <Label htmlFor="city">City *</Label>
                <Input id="city" value={profile.city} onChange={e => set('city', e.target.value)} placeholder="City" />
                {err('city')}
              </div>
              <div>
                <Label htmlFor="pincode">PIN Code *</Label>
                <Input id="pincode" inputMode="numeric" maxLength={6} value={profile.pincode} onChange={e => set('pincode', e.target.value.replace(/\D/g, ''))} placeholder="6-digit PIN" />
                {err('pincode')}
              </div>
              <div>
                <Label>Loan Type *</Label>
                <Select value={profile.loan_type} onValueChange={handleLoanTypeChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{availableProducts.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label htmlFor="amount">Required Loan Amount (₹) *</Label>
                <Input id="amount" type="number" value={profile.required_amount || ''} onChange={e => set('required_amount', Number(e.target.value) || 0)} />
                {err('required_amount')}
              </div>
              <div>
                <Label htmlFor="tenure">Preferred Tenure (months) *</Label>
                <Input id="tenure" type="number" value={profile.tenure_months || ''} onChange={e => set('tenure_months', Number(e.target.value) || 0)} />
                {err('tenure_months')}
              </div>
              <div>
                <Label htmlFor="emi">Maximum Affordable EMI (₹)</Label>
                <Input id="emi" type="number" value={profile.max_affordable_emi ?? ''} onChange={e => set('max_affordable_emi', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
                {err('max_affordable_emi')}
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="purpose">Loan Purpose</Label>
                <Input id="purpose" value={profile.purpose} onChange={e => set('purpose', e.target.value)} placeholder="e.g. Home purchase, business expansion, debt consolidation" />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="bt" className="text-sm">Balance Transfer</Label>
                  <p className="text-xs text-muted-foreground">Customer wants to move an existing loan</p>
                </div>
                <Switch id="bt" checked={profile.is_balance_transfer} onCheckedChange={v => set('is_balance_transfer', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
                <div>
                  <Label htmlFor="sec" className="text-sm">Secured Loan</Label>
                  <p className="text-xs text-muted-foreground">Collateral or property will be offered</p>
                </div>
                <Switch id="sec" checked={profile.secured} onCheckedChange={v => set('secured', v)} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <Label>Employment Type *</Label>
                <Select value={profile.employment_type} onValueChange={v => set('employment_type', v as CustomerProfile['employment_type'])}>
                  <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{EMPLOYMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              {SALARIED_TYPES.has(profile.employment_type) ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <Label htmlFor="gross">Monthly Gross Salary (₹)</Label>
                    <Input id="gross" type="number" value={profile.monthly_gross_salary ?? ''} onChange={e => set('monthly_gross_salary', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="net">Monthly Net (In-Hand) Salary (₹)</Label>
                    <Input id="net" type="number" value={profile.monthly_net_salary ?? ''} onChange={e => set('monthly_net_salary', e.target.value ? Number(e.target.value) : null)} />
                    {err('monthly_net_salary')}
                  </div>
                  <div>
                    <Label htmlFor="company">Company Name</Label>
                    <Input id="company" value={profile.company_name || ''} onChange={e => set('company_name', e.target.value)} />
                  </div>
                  <div>
                    <Label>Employer Category</Label>
                    <Select value={profile.employer_category || undefined} onValueChange={v => set('employer_category', v)}>
                      <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>{EMPLOYER_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="texp">Total Work Experience (months)</Label>
                    <Input id="texp" type="number" value={profile.total_experience_months ?? ''} onChange={e => set('total_experience_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="cexp">Current Company Experience (months)</Label>
                    <Input id="cexp" type="number" value={profile.current_company_experience_months ?? ''} onChange={e => set('current_company_experience_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="sab">Salary Account Bank</Label>
                    <Input id="sab" value={profile.salary_account_bank || ''} onChange={e => set('salary_account_bank', e.target.value)} />
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <Label htmlFor="bname">Business Name</Label>
                    <Input id="bname" value={profile.business_name || ''} onChange={e => set('business_name', e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="btype">Business Type</Label>
                    <Input id="btype" value={profile.business_type || ''} onChange={e => set('business_type', e.target.value)} placeholder="e.g. Retail trade, Manufacturing" />
                  </div>
                  <div>
                    <Label htmlFor="vint">Business Vintage (months)</Label>
                    <Input id="vint" type="number" value={profile.business_vintage_months ?? ''} onChange={e => set('business_vintage_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="turn">Annual Turnover (₹)</Label>
                    <Input id="turn" type="number" value={profile.annual_turnover ?? ''} onChange={e => set('annual_turnover', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="profit">Annual Net Profit (₹)</Label>
                    <Input id="profit" type="number" value={profile.annual_net_profit ?? ''} onChange={e => set('annual_net_profit', e.target.value ? Number(e.target.value) : null)} />
                    {err('annual_net_profit')}
                  </div>
                  <div>
                    <Label htmlFor="ami">Average Monthly Income (₹)</Label>
                    <Input id="ami" type="number" value={profile.avg_monthly_income ?? ''} onChange={e => set('avg_monthly_income', e.target.value ? Number(e.target.value) : null)} />
                    {err('avg_monthly_income')}
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="itr" className="text-sm">ITR Filed Regularly</Label>
                    <Switch id="itr" checked={!!profile.itr_filed} onCheckedChange={v => set('itr_filed', v)} />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="gst" className="text-sm">GST Registered</Label>
                    <Switch id="gst" checked={!!profile.gst_registered} onCheckedChange={v => set('gst_registered', v)} />
                  </div>
                  <div>
                    <Label htmlFor="mbt">Monthly Banking Turnover (₹)</Label>
                    <Input id="mbt" type="number" value={profile.monthly_banking_turnover ?? ''} onChange={e => set('monthly_banking_turnover', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label htmlFor="cibil">CIBIL Score *</Label>
                <Input id="cibil" type="number" value={profile.cibil_score || ''} onChange={e => set('cibil_score', Number(e.target.value) || 0)} placeholder="300 - 900" />
                {err('cibil_score')}
              </div>
              <div>
                <Label htmlFor="exp">Experian Score</Label>
                <Input id="exp" type="number" value={profile.experian_score ?? ''} onChange={e => set('experian_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="eq">Equifax Score</Label>
                <Input id="eq" type="number" value={profile.equifax_score ?? ''} onChange={e => set('equifax_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="crif">CRIF High Mark Score</Label>
                <Input id="crif" type="number" value={profile.crif_score ?? ''} onChange={e => set('crif_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="eemi">Existing Monthly EMI (₹)</Label>
                <Input id="eemi" type="number" value={profile.existing_emi} onChange={e => set('existing_emi', Number(e.target.value) || 0)} />
                {err('existing_emi')}
              </div>
              <div>
                <Label htmlFor="out">Total Outstanding Loans (₹)</Label>
                <Input id="out" type="number" value={profile.total_outstanding_loans ?? ''} onChange={e => set('total_outstanding_loans', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div>
                <Label htmlFor="cco">Credit Card Outstanding (₹)</Label>
                <Input id="cco" type="number" value={profile.credit_card_outstanding ?? ''} onChange={e => set('credit_card_outstanding', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div>
                <Label htmlFor="ccu">Credit Card Utilisation (%)</Label>
                <Input id="ccu" type="number" value={profile.credit_card_utilization_pct ?? ''} onChange={e => set('credit_card_utilization_pct', e.target.value ? Number(e.target.value) : null)} />
                {err('credit_card_utilization_pct')}
              </div>
              <div>
                <Label htmlFor="inq">Recent Credit Inquiries (6 months)</Label>
                <Input id="inq" type="number" value={profile.recent_inquiries ?? ''} onChange={e => set('recent_inquiries', e.target.value ? Number(e.target.value) : 0)} />
                {err('recent_inquiries')}
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="rej" className="text-sm">Previous Loan Rejection</Label>
                <Switch id="rej" checked={!!profile.previous_rejection} onCheckedChange={v => set('previous_rejection', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="def" className="text-sm">Default / Settlement History</Label>
                <Switch id="def" checked={!!profile.default_or_settlement} onCheckedChange={v => set('default_or_settlement', v)} />
              </div>
            </div>
          )}

          {step === 4 && (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              {isSecuredProduct
                ? 'Property details help compute the loan-to-value ratio and secured-lender eligibility.'
                : `${profile.loan_type} is an unsecured product — property details are not required. You can proceed to analyse.`}
            </p>
          )}
          {step === 4 && isSecuredProduct && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label htmlFor="ploc">Property Location</Label>
                <Input id="ploc" value={profile.property?.location || ''} onChange={e => set('property', { ...profile.property, location: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="ptype">Property Type</Label>
                <Select value={profile.property?.property_type || undefined} onValueChange={v => set('property', { ...profile.property, property_type: v })}>
                  <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent>
                    {['Flat / Apartment', 'Independent House', 'Plot of Land', 'Commercial Property', 'Industrial Property'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="pval">Market Value (₹) *</Label>
                <Input id="pval" type="number" value={profile.property?.market_value ?? ''} onChange={e => set('property', { ...profile.property, market_value: e.target.value ? Number(e.target.value) : null })} />
                {err('property_market_value')}
              </div>
              <div>
                <Label htmlFor="pown">Ownership Status</Label>
                <Select value={profile.property?.ownership_status || undefined} onValueChange={v => set('property', { ...profile.property, ownership_status: v })}>
                  <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    {['Self-Owned', 'Joint with Spouse', 'Joint with Family', 'Owned by Parent / Relative', 'Under Agreement'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="ploan">Existing Loan on Property (₹)</Label>
                <Input id="ploan" type="number" value={profile.property?.existing_loan_on_property ?? ''} onChange={e => set('property', { ...profile.property, existing_loan_on_property: e.target.value ? Number(e.target.value) : null })} />
              </div>
              <div>
                <Label htmlFor="pdoc">Documentation Status</Label>
                <Select value={profile.property?.documentation_status || undefined} onValueChange={v => set('property', { ...profile.property, documentation_status: v })}>
                  <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    {['Complete & Clear Title', 'Pending Mutation', 'Under Agreement / GPA', 'Legal Verification Required'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="pltv">Requested LTV (%)</Label>
                <Input id="pltv" type="number" value={profile.property?.requested_ltv_pct ?? ''} onChange={e => set('property', { ...profile.property, requested_ltv_pct: e.target.value ? Number(e.target.value) : null })} />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t pt-4">
            <Button variant="outline" onClick={back} disabled={step === 0 || analysing}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={next} className="bg-primary text-white hover:bg-primary/90">
                Next <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={analyse} disabled={analysing || dataLoading} className="bg-emerald-600 text-white hover:bg-emerald-700">
                {analysing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
                {analysing ? 'Analysing...' : 'ANALYSE CUSTOMER PROFILE'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
