'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  FileUp,
  Loader2,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ForecastResults } from '@/components/forecast-results';
import { DocumentAutofill, FieldStatusBadge } from '@/components/document-autofill';
import { useFormState, validateStep, type FormErrors } from '@/lib/form-state';
import { PRODUCT_OPTIONS, SALARIED_TYPES } from '@/lib/products';
import { useLenderData } from '@/lib/use-lender-data';
import { runForecast } from '@/lib/forecasting';
import { getSupabase } from '@/lib/supabase';
import {
  CHECKLIST_LOAN_CATEGORIES,
  applyConflictResolution,
  mapExtractionToProfile,
  resolveChecklistCategory,
  type DocumentExtractionResponse,
  type FieldStatusMap,
  type UploadedDocumentRecord,
} from '@/lib/document-extraction';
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
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ForecastPageInner />
    </Suspense>
  );
}

function ForecastPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, set, setProfile, isSecuredProduct, isSalaried } = useFormState();
  const { lenders, products, loading: dataLoading, error: dataError } = useLenderData();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [analysing, setAnalysing] = useState(false);
  const [result, setResult] = useState<ForecastResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Entry mode: Option A (manual — default unchanged) vs Option B (document upload & auto-fill)
  const [entryMode, setEntryMode] = useState<'manual' | 'upload'>('manual');
  const [docLoanCategory, setDocLoanCategory] = useState<string>('Home Loan');
  const [extraction, setExtraction] = useState<DocumentExtractionResponse | null>(null);
  const [fieldStatuses, setFieldStatuses] = useState<FieldStatusMap>({});
  const [resolvedConflicts, setResolvedConflicts] = useState<Record<string, string>>({});
  const [mappingNote, setMappingNote] = useState<string | null>(null);
  const [mappedCount, setMappedCount] = useState(0);
  const [autoFillApplied, setAutoFillApplied] = useState(false);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocumentRecord[]>([]);
  const [linkedLeadId, setLinkedLeadId] = useState<string | null>(null);
  const [linkedLeadName, setLinkedLeadName] = useState<string | null>(null);

  // Support optional ?mode=upload and ?lead=<id> CRM linking without affecting normal manual usage
  useEffect(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'upload') setEntryMode('upload');

    const leadParam = searchParams.get('lead');
    if (leadParam) {
      setLinkedLeadId(leadParam);
      const supabase = getSupabase();
      if (supabase) {
        supabase
          .from('leads')
          .select('id, customer_name, mobile, city, state, pincode, loan_category, required_loan_amount, employment_type, monthly_income, cibil_score')
          .eq('id', leadParam)
          .maybeSingle()
          .then(({ data }) => {
            if (!data) return;
            setLinkedLeadName(data.customer_name || null);
            const cat = resolveChecklistCategory(data.loan_category || 'Personal Loan');
            setDocLoanCategory(cat);
            setProfile(prev => ({
              ...prev,
              customer_name: prev.customer_name || data.customer_name || '',
              mobile: prev.mobile || (data.mobile ? String(data.mobile).replace(/\D/g, '').slice(-10) : ''),
              city: prev.city || data.city || '',
              state: prev.state || data.state || '',
              pincode: prev.pincode || data.pincode || '',
              loan_type: data.loan_category && (PRODUCT_OPTIONS as readonly string[]).includes(data.loan_category)
                ? data.loan_category
                : prev.loan_type,
              secured: data.loan_category ? isSecuredProductOf(data.loan_category) : prev.secured,
              required_amount: data.required_loan_amount ? Number(data.required_loan_amount) : prev.required_amount,
              cibil_score: data.cibil_score ? Number(data.cibil_score) : prev.cibil_score,
              monthly_net_salary:
                data.monthly_income && (!data.employment_type || SALARIED_TYPES.has(data.employment_type))
                  ? Number(data.monthly_income)
                  : prev.monthly_net_salary,
              avg_monthly_income:
                data.monthly_income && data.employment_type && !SALARIED_TYPES.has(data.employment_type)
                  ? Number(data.monthly_income)
                  : prev.avg_monthly_income,
            }));
          });
      }
    }

    // Preserve prefill from calculators page if present
    try {
      const prefillRaw = sessionStorage.getItem('vf_forecast_prefill');
      if (prefillRaw) {
        sessionStorage.removeItem('vf_forecast_prefill');
        const pf = JSON.parse(prefillRaw) as Record<string, unknown>;
        setProfile(prev => ({
          ...prev,
          ...(typeof pf.required_amount === 'number' && pf.required_amount > 0 ? { required_amount: pf.required_amount } : {}),
          ...(typeof pf.tenure_months === 'number' && pf.tenure_months > 0 ? { tenure_months: pf.tenure_months } : {}),
          ...(typeof pf.loan_type === 'string' && pf.loan_type ? { loan_type: pf.loan_type, secured: isSecuredProductOf(pf.loan_type) } : {}),
        }));
      }
    } catch {
      // Ignore invalid sessionStorage data
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availableProducts = useMemo(() => {
    const names = new Set(products.filter(p => p.is_active).map(p => p.product_name));
    return PRODUCT_OPTIONS.filter(p => names.has(p));
  }, [products]);

  // Wrap setter so manual edits mark field status as 'manual' after auto-fill
  function setField<K extends keyof CustomerProfile>(key: K, value: CustomerProfile[K]) {
    set(key, value);
    if (autoFillApplied) {
      setFieldStatuses(prev => ({ ...prev, [key]: 'manual' }));
    }
  }

  function handleLoanTypeChange(v: string) {
    setField('loan_type', v);
    set('secured', isSecuredProductOf(v));
    if (!isSecuredProductOf(v)) setProfile(p => ({ ...p, property: null }));
    if ((CHECKLIST_LOAN_CATEGORIES as readonly string[]).includes(v)) {
      setDocLoanCategory(v);
    } else {
      setDocLoanCategory(resolveChecklistCategory(v));
    }
  }
  function isSecuredProductOf(v: string) {
    return [
      'Home Loan', 'Loan Against Property', 'Cash Credit', 'Overdraft',
      'Commercial Vehicle Loan', 'Used Car Loan', 'New Car Loan', 'Gold Loan', 'Home Loan Top-up',
    ].includes(v);
  }

  function handleExtractionComplete(payload: {
    extraction: DocumentExtractionResponse;
    loanCategory: string;
    uploadedDocs: UploadedDocumentRecord[];
    consentGivenAt: string;
  }) {
    const { nextProfile, statuses, mappedCount: count, mappingNote: note } = mapExtractionToProfile(
      profile,
      payload.extraction,
      payload.loanCategory
    );
    setProfile(nextProfile);
    setFieldStatuses(statuses);
    setExtraction(payload.extraction);
    setResolvedConflicts({});
    setMappingNote(note);
    setMappedCount(count);
    setUploadedDocs(payload.uploadedDocs);
    setAutoFillApplied(true);
    setErrors({});
    setStep(0);
    // Scroll to the populated existing form for immediate review
    setTimeout(() => {
      document.getElementById('existing-forecast-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function handleResolveConflict(field: string, chosenValue: string) {
    setProfile(prev => applyConflictResolution(prev, field, chosenValue));
    setResolvedConflicts(prev => ({ ...prev, [field]: chosenValue }));
    setFieldStatuses(prev => ({ ...prev, [field]: 'verified' }));
    // Clear any validation error on that field if present
    setErrors(prev => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  }

  const unresolvedConflicts = useMemo(() => {
    if (!extraction) return [];
    return extraction.conflicts.filter(c => !(c.field in resolvedConflicts));
  }, [extraction, resolvedConflicts]);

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

  // Validates ALL steps (0–4) when triggered from START LOAN FORECASTING after auto-fill,
  // preserving exact existing validateStep() rules and jumping to the first incomplete step.
  function validateAllSteps(): boolean {
    const combined: FormErrors = {};
    let firstInvalidStep: number | null = null;
    for (let s = 0; s < STEPS.length; s++) {
      const stepErrs = validateStep(s, profile, isSecuredProduct);
      if (s === 4 && !isSecuredProduct) delete stepErrs.property_market_value;
      if (Object.keys(stepErrs).length > 0) {
        if (firstInvalidStep === null) firstInvalidStep = s;
        Object.assign(combined, stepErrs);
      }
    }
    setErrors(combined);
    if (firstInvalidStep !== null) {
      setStep(firstInvalidStep);
      setTimeout(() => {
        document.getElementById('existing-forecast-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return false;
    }
    return true;
  }

  async function analyse() {
    const isValid = autoFillApplied ? validateAllSteps() : (() => {
      const errs = validateStep(4, profile, isSecuredProduct);
      if (!isSecuredProduct) delete errs.property_market_value;
      setErrors(errs);
      return Object.keys(errs).length === 0;
    })();
    if (!isValid) return;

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
        <h1 className="text-2xl font-bold tracking-tight text-foreground">New Loan Forecast</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the customer&apos;s details to forecast matching lenders, eligibility and estimated EMIs.
        </p>
      </div>

      {dataError ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{dataError}</CardContent>
        </Card>
      ) : null}

      {/* Entry option selector: Option A (Manual) vs Option B (Upload Documents & Auto-Fill) */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setEntryMode('manual')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
            entryMode === 'manual'
              ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
              : 'border-border bg-white hover:border-input'
          }`}
        >
          <div className={`rounded-lg p-2 ${entryMode === 'manual' ? 'bg-primary text-white' : 'bg-muted text-slate-600'}`}>
            <ClipboardEdit className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">
              Option A: Fill Customer Details Manually
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Enter details step by step using the standard customer information form.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setEntryMode('upload')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
            entryMode === 'upload'
              ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500/20'
              : 'border-border bg-white hover:border-input'
          }`}
        >
          <div className={`rounded-lg p-2 ${entryMode === 'upload' ? 'bg-[#16875D] text-white' : 'bg-muted text-slate-600'}`}>
            <FileUp className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">
              Option B: Upload Documents &amp; Auto-Fill Details
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Upload PDF or image documents to auto-fill the same existing form before forecasting.
            </p>
          </div>
        </button>
      </div>

      {entryMode === 'upload' ? (
        <DocumentAutofill
          selectedLoanCategory={docLoanCategory}
          onLoanCategoryChange={cat => {
            setDocLoanCategory(cat);
            if ((PRODUCT_OPTIONS as readonly string[]).includes(cat)) {
              handleLoanTypeChange(cat);
            } else if (cat === 'Mortgage Loan') {
              handleLoanTypeChange('Loan Against Property');
            }
          }}
          leadId={linkedLeadId}
          leadName={linkedLeadName}
          onExtractionComplete={handleExtractionComplete}
          onUploadedDocsChange={setUploadedDocs}
        />
      ) : null}

      {/* Extraction summary, masked IDs, missing checklist items & conflict resolution */}
      {autoFillApplied && extraction ? (
        <div className="space-y-4">
          <Card className="border-emerald-200 bg-emerald-50/50">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base text-emerald-950">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" />
                  Auto-Fill Ready — {mappedCount} field{mappedCount === 1 ? '' : 's'} populated in existing form
                </span>
                <span className="flex items-center gap-1.5 text-xs font-normal text-emerald-800">
                  <ShieldCheck className="h-4 w-4" /> Sensitive IDs masked
                </span>
              </CardTitle>
              <CardDescription className="text-emerald-900/80">
                Review and edit any field below before starting loan forecasting. Fields are tagged as Extracted, Manual, Missing, Conflict, or Verified.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {mappingNote ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                  {mappingNote}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {extraction.extracted_fields.pan_masked ? (
                  <Badge variant="outline" className="bg-white text-foreground">
                    PAN: {extraction.extracted_fields.pan_masked}
                  </Badge>
                ) : null}
                {extraction.extracted_fields.aadhaar_masked ? (
                  <Badge variant="outline" className="bg-white text-foreground">
                    Aadhaar: {extraction.extracted_fields.aadhaar_masked}
                  </Badge>
                ) : null}
                {extraction.extracted_fields.bank_account_masked ? (
                  <Badge variant="outline" className="bg-white text-foreground">
                    Bank A/C: {extraction.extracted_fields.bank_account_masked}
                  </Badge>
                ) : null}
                {uploadedDocs.length > 0 ? (
                  <Badge variant="secondary">
                    {uploadedDocs.length} document{uploadedDocs.length === 1 ? '' : 's'} processed
                  </Badge>
                ) : null}
              </div>

              {extraction.documents.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {extraction.documents.map((doc, idx) => (
                    <div key={`${doc.file_name}-${idx}`} className="rounded-lg border border-emerald-200/70 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-foreground">{doc.file_name}</span>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {doc.detected_type}
                        </Badge>
                      </div>
                      {doc.summary ? <p className="mt-1 text-muted-foreground">{doc.summary}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {extraction.extracted_fields.bank_transaction_summary ? (
                <div className="rounded-lg border border-border bg-white p-2.5 text-slate-700">
                  <span className="font-semibold">Bank Transaction Summary: </span>
                  {extraction.extracted_fields.bank_transaction_summary}
                </div>
              ) : null}

              {extraction.missing_mandatory_documents.length > 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                  <span className="font-semibold">Missing mandatory checklist documents: </span>
                  {extraction.missing_mandatory_documents.join(', ')}
                </div>
              ) : null}

              {extraction.verification_notes.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-slate-700">
                  {extraction.verification_notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          {extraction.conflicts.length > 0 ? (
            <Alert className="border-amber-300 bg-amber-50 text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <AlertTitle className="text-sm font-semibold">
                Conflicting Values Detected ({unresolvedConflicts.length} pending confirmation)
              </AlertTitle>
              <AlertDescription className="mt-2 space-y-3 text-xs">
                <p>Multiple uploaded documents reported different values for the fields below. Select the correct value to update the existing form.</p>
                {extraction.conflicts.map(conflict => {
                  const chosen = resolvedConflicts[conflict.field];
                  return (
                    <div key={conflict.field} className="rounded-lg border border-amber-200 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{conflict.label}</span>
                        {chosen ? (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                            Confirmed: {chosen}
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                            Confirmation required
                          </Badge>
                        )}
                      </div>
                      {conflict.note ? <p className="mt-1 text-muted-foreground">{conflict.note}</p> : null}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {conflict.values.map((option, idx) => (
                          <Button
                            key={`${conflict.field}-${idx}`}
                            type="button"
                            size="sm"
                            variant={chosen === option.value ? 'default' : 'outline'}
                            className="h-auto py-1.5 text-xs"
                            onClick={() => handleResolveConflict(conflict.field, option.value)}
                          >
                            <span className="font-medium">{option.value}</span>
                            <span className="ml-1.5 opacity-75">({option.source_document})</span>
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
            <div>
              <div className="text-sm font-semibold text-foreground">Ready to run the existing forecasting engine?</div>
              <p className="text-xs text-muted-foreground">
                Validates all required fields and submits the exact same customer profile to the existing bank matching &amp; scoring engine.
              </p>
            </div>
            <Button
              type="button"
              onClick={analyse}
              disabled={analysing || dataLoading}
              className="bg-[#16875D] px-6 text-white hover:bg-[#0B3D2E]"
            >
              {analysing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
              {analysing ? 'Forecasting...' : 'START LOAN FORECASTING'}
            </Button>
          </div>
        </div>
      ) : null}

      <div id="existing-forecast-form" className="scroll-mt-6 space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STEPS.map((label, i) => (
            <button
              key={label}
              onClick={() => (i < step || autoFillApplied) && setStep(i)}
              className={`flex min-w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                i === step ? 'bg-primary text-white' : i < step || autoFillApplied ? 'bg-emerald-50 text-[#16875D] dark:text-[#2DBF91] hover:bg-emerald-100' : 'bg-muted text-slate-500'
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
                  <Label htmlFor="name">
                    Customer Name *
                    <FieldStatusBadge status={fieldStatuses.customer_name} />
                  </Label>
                  <Input id="name" value={profile.customer_name} onChange={e => setField('customer_name', e.target.value)} placeholder="Full name" />
                  {err('customer_name')}
                </div>
                <div>
                  <Label htmlFor="age">
                    Age *
                    <FieldStatusBadge status={fieldStatuses.age} />
                  </Label>
                  <Input id="age" type="number" value={profile.age || ''} onChange={e => setField('age', Number(e.target.value) || 0)} placeholder="Years" />
                  {err('age')}
                </div>
                <div>
                  <Label htmlFor="mobile">
                    Mobile Number *
                    <FieldStatusBadge status={fieldStatuses.mobile} />
                  </Label>
                  <Input id="mobile" inputMode="numeric" maxLength={10} value={profile.mobile} onChange={e => setField('mobile', e.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile" />
                  {err('mobile')}
                </div>
                <div>
                  <Label>
                    State *
                    <FieldStatusBadge status={fieldStatuses.state} />
                  </Label>
                  <Select value={profile.state || undefined} onValueChange={v => setField('state', v)}>
                    <SelectTrigger><SelectValue placeholder="Select state" /></SelectTrigger>
                    <SelectContent>{INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                  {err('state')}
                </div>
                <div>
                  <Label htmlFor="city">
                    City *
                    <FieldStatusBadge status={fieldStatuses.city} />
                  </Label>
                  <Input id="city" value={profile.city} onChange={e => setField('city', e.target.value)} placeholder="City" />
                  {err('city')}
                </div>
                <div>
                  <Label htmlFor="pincode">
                    PIN Code *
                    <FieldStatusBadge status={fieldStatuses.pincode} />
                  </Label>
                  <Input id="pincode" inputMode="numeric" maxLength={6} value={profile.pincode} onChange={e => setField('pincode', e.target.value.replace(/\D/g, ''))} placeholder="6-digit PIN" />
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
                <Label>
                  Employment Type *
                  <FieldStatusBadge status={fieldStatuses.employment_type} />
                </Label>
                <Select value={profile.employment_type} onValueChange={v => setField('employment_type', v as CustomerProfile['employment_type'])}>
                  <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{EMPLOYMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              {SALARIED_TYPES.has(profile.employment_type) ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <Label htmlFor="gross">
                      Monthly Gross Salary (₹)
                      <FieldStatusBadge status={fieldStatuses.monthly_gross_salary} />
                    </Label>
                    <Input id="gross" type="number" value={profile.monthly_gross_salary ?? ''} onChange={e => setField('monthly_gross_salary', e.target.value ? Number(e.target.value) : null)} />
                    {err('monthly_gross_salary')}
                  </div>
                  <div>
                    <Label htmlFor="net">
                      Monthly Net (In-Hand) Salary (₹)
                      <FieldStatusBadge status={fieldStatuses.monthly_net_salary} />
                    </Label>
                    <Input id="net" type="number" value={profile.monthly_net_salary ?? ''} onChange={e => setField('monthly_net_salary', e.target.value ? Number(e.target.value) : null)} />
                    {err('monthly_net_salary')}
                  </div>
                  <div>
                    <Label htmlFor="company">
                      Company Name
                      <FieldStatusBadge status={fieldStatuses.company_name} />
                    </Label>
                    <Input id="company" value={profile.company_name || ''} onChange={e => setField('company_name', e.target.value)} />
                  </div>
                  <div>
                    <Label>Employer Category</Label>
                    <Select value={profile.employer_category || undefined} onValueChange={v => setField('employer_category', v)}>
                      <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>{EMPLOYER_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="texp">
                      Total Work Experience (months)
                      <FieldStatusBadge status={fieldStatuses.total_experience_months} />
                    </Label>
                    <Input id="texp" type="number" value={profile.total_experience_months ?? ''} onChange={e => setField('total_experience_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="cexp">Current Company Experience (months)</Label>
                    <Input id="cexp" type="number" value={profile.current_company_experience_months ?? ''} onChange={e => setField('current_company_experience_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="sab">
                      Salary Account Bank
                      <FieldStatusBadge status={fieldStatuses.salary_account_bank} />
                    </Label>
                    <Input id="sab" value={profile.salary_account_bank || ''} onChange={e => setField('salary_account_bank', e.target.value)} />
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <Label htmlFor="bname">
                      Business Name
                      <FieldStatusBadge status={fieldStatuses.business_name} />
                    </Label>
                    <Input id="bname" value={profile.business_name || ''} onChange={e => setField('business_name', e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="btype">
                      Business Type
                      <FieldStatusBadge status={fieldStatuses.business_type} />
                    </Label>
                    <Input id="btype" value={profile.business_type || ''} onChange={e => setField('business_type', e.target.value)} placeholder="e.g. Retail trade, Manufacturing" />
                  </div>
                  <div>
                    <Label htmlFor="vint">
                      Business Vintage (months)
                      <FieldStatusBadge status={fieldStatuses.business_vintage_months} />
                    </Label>
                    <Input id="vint" type="number" value={profile.business_vintage_months ?? ''} onChange={e => setField('business_vintage_months', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="turn">
                      Annual Turnover (₹)
                      <FieldStatusBadge status={fieldStatuses.annual_turnover} />
                    </Label>
                    <Input id="turn" type="number" value={profile.annual_turnover ?? ''} onChange={e => setField('annual_turnover', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                  <div>
                    <Label htmlFor="profit">
                      Annual Net Profit (₹)
                      <FieldStatusBadge status={fieldStatuses.annual_net_profit} />
                    </Label>
                    <Input id="profit" type="number" value={profile.annual_net_profit ?? ''} onChange={e => setField('annual_net_profit', e.target.value ? Number(e.target.value) : null)} />
                    {err('annual_net_profit')}
                  </div>
                  <div>
                    <Label htmlFor="ami">
                      Average Monthly Income (₹)
                      <FieldStatusBadge status={fieldStatuses.avg_monthly_income} />
                    </Label>
                    <Input id="ami" type="number" value={profile.avg_monthly_income ?? ''} onChange={e => setField('avg_monthly_income', e.target.value ? Number(e.target.value) : null)} />
                    {err('avg_monthly_income')}
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="itr" className="text-sm">
                      ITR Filed Regularly
                      <FieldStatusBadge status={fieldStatuses.itr_filed} />
                    </Label>
                    <Switch id="itr" checked={!!profile.itr_filed} onCheckedChange={v => setField('itr_filed', v)} />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="gst" className="text-sm">
                      GST Registered
                      <FieldStatusBadge status={fieldStatuses.gst_registered} />
                    </Label>
                    <Switch id="gst" checked={!!profile.gst_registered} onCheckedChange={v => setField('gst_registered', v)} />
                  </div>
                  <div>
                    <Label htmlFor="mbt">
                      Monthly Banking Turnover (₹)
                      <FieldStatusBadge status={fieldStatuses.monthly_banking_turnover} />
                    </Label>
                    <Input id="mbt" type="number" value={profile.monthly_banking_turnover ?? ''} onChange={e => setField('monthly_banking_turnover', e.target.value ? Number(e.target.value) : null)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label htmlFor="cibil">
                  CIBIL Score *
                  <FieldStatusBadge status={fieldStatuses.cibil_score} />
                </Label>
                <Input id="cibil" type="number" value={profile.cibil_score || ''} onChange={e => setField('cibil_score', Number(e.target.value) || 0)} placeholder="300 - 900" />
                {err('cibil_score')}
              </div>
              <div>
                <Label htmlFor="exp">Experian Score</Label>
                <Input id="exp" type="number" value={profile.experian_score ?? ''} onChange={e => setField('experian_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="eq">Equifax Score</Label>
                <Input id="eq" type="number" value={profile.equifax_score ?? ''} onChange={e => setField('equifax_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="crif">CRIF High Mark Score</Label>
                <Input id="crif" type="number" value={profile.crif_score ?? ''} onChange={e => setField('crif_score', e.target.value ? Number(e.target.value) : null)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="eemi">
                  Existing Monthly EMI (₹)
                  <FieldStatusBadge status={fieldStatuses.existing_emi} />
                </Label>
                <Input id="eemi" type="number" value={profile.existing_emi} onChange={e => setField('existing_emi', Number(e.target.value) || 0)} />
                {err('existing_emi')}
              </div>
              <div>
                <Label htmlFor="out">
                  Total Outstanding Loans (₹)
                  <FieldStatusBadge status={fieldStatuses.total_outstanding_loans} />
                </Label>
                <Input id="out" type="number" value={profile.total_outstanding_loans ?? ''} onChange={e => setField('total_outstanding_loans', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div>
                <Label htmlFor="cco">Credit Card Outstanding (₹)</Label>
                <Input id="cco" type="number" value={profile.credit_card_outstanding ?? ''} onChange={e => setField('credit_card_outstanding', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div>
                <Label htmlFor="ccu">Credit Card Utilisation (%)</Label>
                <Input id="ccu" type="number" value={profile.credit_card_utilization_pct ?? ''} onChange={e => setField('credit_card_utilization_pct', e.target.value ? Number(e.target.value) : null)} />
                {err('credit_card_utilization_pct')}
              </div>
              <div>
                <Label htmlFor="inq">Recent Credit Inquiries (6 months)</Label>
                <Input id="inq" type="number" value={profile.recent_inquiries ?? ''} onChange={e => setField('recent_inquiries', e.target.value ? Number(e.target.value) : 0)} />
                {err('recent_inquiries')}
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="rej" className="text-sm">Previous Loan Rejection</Label>
                <Switch id="rej" checked={!!profile.previous_rejection} onCheckedChange={v => setField('previous_rejection', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="def" className="text-sm">Default / Settlement History</Label>
                <Switch id="def" checked={!!profile.default_or_settlement} onCheckedChange={v => setField('default_or_settlement', v)} />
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
                <Label htmlFor="ploc">
                  Property Location
                  <FieldStatusBadge status={fieldStatuses.property_location} />
                </Label>
                <Input id="ploc" value={profile.property?.location || ''} onChange={e => { set('property', { ...profile.property, location: e.target.value }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, property_location: 'manual' })); }} />
              </div>
              <div>
                <Label htmlFor="ptype">
                  Property Type
                  <FieldStatusBadge status={fieldStatuses.property_type} />
                </Label>
                <Select value={profile.property?.property_type || undefined} onValueChange={v => { set('property', { ...profile.property, property_type: v }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, property_type: 'manual' })); }}>
                  <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent>
                    {['Flat / Apartment', 'Independent House', 'Plot of Land', 'Commercial Property', 'Industrial Property'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="pval">
                  Market Value (₹) *
                  <FieldStatusBadge status={fieldStatuses.property_market_value} />
                </Label>
                <Input id="pval" type="number" value={profile.property?.market_value ?? ''} onChange={e => { set('property', { ...profile.property, market_value: e.target.value ? Number(e.target.value) : null }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, property_market_value: 'manual' })); }} />
                {err('property_market_value')}
              </div>
              <div>
                <Label htmlFor="pown">
                  Ownership Status
                  <FieldStatusBadge status={fieldStatuses.property_ownership_status} />
                </Label>
                <Select value={profile.property?.ownership_status || undefined} onValueChange={v => { set('property', { ...profile.property, ownership_status: v }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, property_ownership_status: 'manual' })); }}>
                  <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    {['Self-Owned', 'Joint with Spouse', 'Joint with Family', 'Owned by Parent / Relative', 'Under Agreement'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="ploan">
                  Existing Loan on Property (₹)
                  <FieldStatusBadge status={fieldStatuses.existing_loan_on_property} />
                </Label>
                <Input id="ploan" type="number" value={profile.property?.existing_loan_on_property ?? ''} onChange={e => { set('property', { ...profile.property, existing_loan_on_property: e.target.value ? Number(e.target.value) : null }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, existing_loan_on_property: 'manual' })); }} />
              </div>
              <div>
                <Label htmlFor="pdoc">
                  Documentation Status
                  <FieldStatusBadge status={fieldStatuses.property_documentation_status} />
                </Label>
                <Select value={profile.property?.documentation_status || undefined} onValueChange={v => { set('property', { ...profile.property, documentation_status: v }); if (autoFillApplied) setFieldStatuses(p => ({ ...p, property_documentation_status: 'manual' })); }}>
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <Button variant="outline" onClick={back} disabled={step === 0 || analysing}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {autoFillApplied && step < STEPS.length - 1 ? (
                <Button onClick={analyse} disabled={analysing || dataLoading} className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
                  {analysing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
                  {analysing ? 'Forecasting...' : 'START LOAN FORECASTING'}
                </Button>
              ) : null}
              {step < STEPS.length - 1 ? (
                <Button onClick={next} className="bg-primary text-white hover:bg-primary/90">
                  Next <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={analyse} disabled={analysing || dataLoading} className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
                  {analysing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
                  {analysing ? 'Analysing...' : autoFillApplied ? 'START LOAN FORECASTING' : 'ANALYSE CUSTOMER PROFILE'}
                </Button>
              )}
            </div>
          </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
