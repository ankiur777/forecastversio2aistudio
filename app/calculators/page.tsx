'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Calculator } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { EmiCalculator, HomeLoanEligibilityCalculator } from '@/components/calculators/emi-home';
import {
  BalanceTransferCalculator,
  BusinessLoanCalculator,
  FoirCalculator,
  LapCalculator,
  LtvCalculator,
  PersonalLoanEligibilityCalculator,
  PrepaymentCalculator,
  RateComparisonCalculator,
  StampDutyCalculator,
  TenureCalculator,
} from '@/components/calculators/advanced';
import { getSupabase } from '@/lib/supabase';
import type { CustomerProfile, Lender, LoanProduct } from '@/lib/types';
import { runForecast } from '@/lib/forecasting';

const CALCULATORS = [
  { slug: 'emi', label: 'EMI Calculator' },
  { slug: 'home-eligibility', label: 'Home Loan Eligibility' },
  { slug: 'personal-eligibility', label: 'Personal Loan Eligibility' },
  { slug: 'business-loan', label: 'Business Loan' },
  { slug: 'lap', label: 'Loan Against Property' },
  { slug: 'balance-transfer', label: 'Balance Transfer' },
  { slug: 'foir', label: 'FOIR Calculator' },
  { slug: 'ltv', label: 'LTV Calculator' },
  { slug: 'rate-comparison', label: 'Interest Rate Comparison' },
  { slug: 'prepayment', label: 'Prepayment Calculator' },
  { slug: 'tenure', label: 'Loan Tenure Calculator' },
  { slug: 'stamp-duty', label: 'Stamp Duty Estimator' },
];

function CalculatorContent() {
  const params = useSearchParams();
  const router = useRouter();
  const active = params.get('calc') || 'emi';
  const leadId = params.get('lead');

  const [prefill, setPrefill] = useState<{ income?: number; emi?: number; months?: number; tenure?: number; amount?: number; rate?: number } | undefined>();
  const [prefillLeadName, setPrefillLeadName] = useState<string | null>(null);
  const [lenderRates, setLenderRates] = useState<{ name: string; rate: number }[] | undefined>();

  useEffect(() => {
    if (!leadId) return;
    const supabase = getSupabase();
    if (!supabase) return;
    supabase
      .from('leads')
      .select('customer_name, monthly_income, required_loan_amount, loan_category, cibil_score, existing_emi')
      .eq('id', leadId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setPrefillLeadName(data.customer_name);
        setPrefill({
          income: data.monthly_income ? Number(data.monthly_income) : undefined,
          emi: data.existing_emi ? Number(data.existing_emi) : undefined,
          amount: data.required_loan_amount ? Number(data.required_loan_amount) : undefined,
        });
      });
  }, [leadId]);

  useEffect(() => {
    if (active !== 'rate-comparison') return;
    const supabase = getSupabase();
    if (!supabase) return;
    (async () => {
      const [lRes, pRes] = await Promise.all([
        supabase.from('lenders').select('id, brand_name, legal_name, is_active').eq('is_active', true),
        supabase.from('loan_products').select('lender_id, product_name, interest_min').eq('is_active', true).eq('product_name', 'Personal Loan'),
      ]);
      if (lRes.error || pRes.error) return;
      const byId = new Map(
        ((lRes.data || []) as Pick<Lender, 'id' | 'brand_name' | 'legal_name'>[]).map(l => [l.id, l.brand_name || l.legal_name])
      );
      const rates = ((pRes.data || []) as Pick<LoanProduct, 'lender_id' | 'interest_min'>[])
        .filter(p => p.interest_min != null && byId.has(p.lender_id))
        .slice(0, 8)
        .map(p => ({ name: byId.get(p.lender_id) || '', rate: Number(p.interest_min) }));
      if (rates.length > 0) setLenderRates(rates);
    })();
  }, [active]);

  function findBanks() {
    if (!leadId) {
      router.push('/forecast');
      return;
    }
    // Build a minimal profile from the lead and open the forecasting engine
    const supabase = getSupabase();
    if (!supabase) return;
    supabase
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .maybeSingle()
      .then(({ data: lead }) => {
        if (!lead) return;
        // Store the lead snapshot and route to the forecast page prefilled
        sessionStorage.setItem('vf_forecast_prefill', JSON.stringify({
          customer_name: lead.customer_name,
          mobile: lead.mobile,
          city: lead.city || '',
          state: lead.state || '',
          loan_type: lead.loan_category,
          required_amount: Number(lead.required_loan_amount) || 500000,
          cibil_score: lead.cibil_score || 700,
          monthly_gross_salary: lead.monthly_income ? Number(lead.monthly_income) : null,
          existing_emi: lead.existing_emi ? Number(lead.existing_emi) : 0,
          employment_type: lead.employment_type || 'Salaried',
        }));
        router.push(`/forecast?lead=${leadId}`);
      });
  }

  const body = useMemo(() => {
    switch (active) {
      case 'emi': return <EmiCalculator prefill={prefill} />;
      case 'home-eligibility': return <HomeLoanEligibilityCalculator prefill={prefill} />;
      case 'personal-eligibility': return <PersonalLoanEligibilityCalculator prefill={prefill} />;
      case 'business-loan': return <BusinessLoanCalculator />;
      case 'lap': return <LapCalculator />;
      case 'balance-transfer': return <BalanceTransferCalculator />;
      case 'foir': return <FoirCalculator />;
      case 'ltv': return <LtvCalculator />;
      case 'rate-comparison': return <RateComparisonCalculator lenderRates={lenderRates} />;
      case 'prepayment': return <PrepaymentCalculator />;
      case 'tenure': return <TenureCalculator />;
      case 'stamp-duty': return <StampDutyCalculator />;
      default: return <EmiCalculator prefill={prefill} />;
    }
  }, [active, prefill, lenderRates]);

  const current = CALCULATORS.find(c => c.slug === active);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <Calculator className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" /> Loan Calculators
        </h1>
        {prefillLeadName ? (
          <p className="mt-1 text-sm text-[#16875D] dark:text-[#2DBF91]">
            Prefilled from customer record: <span className="font-semibold">{prefillLeadName}</span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            Deterministic financial calculations using standard formulas — no estimates are invented.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {CALCULATORS.map(c => (
          <Button
            key={c.slug}
            asChild
            size="sm"
            variant={active === c.slug ? 'default' : 'outline'}
            className={active === c.slug ? 'bg-primary text-white hover:bg-primary/90' : ''}
          >
            <a href={`/calculators?calc=${c.slug}${leadId ? `&lead=${leadId}` : ''}`}>{c.label}</a>
          </Button>
        ))}
      </div>

      {body}

      {leadId ? (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-sm text-emerald-900">
              Working on a customer record. Results can be saved to the profile, and you can check bank
              eligibility next.
            </p>
            <Button size="sm" className="bg-[#16875D] text-white hover:bg-[#0B3D2E]" onClick={findBanks}>
              Find Suitable Banks
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export default function CalculatorsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <CalculatorContent />
    </Suspense>
  );
}
