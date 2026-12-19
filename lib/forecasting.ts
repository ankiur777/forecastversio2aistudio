import type {
  CustomerProfile,
  EligibilityCheck,
  Lender,
  LenderRecommendation,
  LoanProduct,
} from './types';

export const DEFAULT_WEIGHTS = {
  eligibility: 0.35,
  repayment: 0.2,
  credit: 0.15,
  amountTenure: 0.1,
  geographic: 0.1,
  rate: 0.1,
};

export type Weights = typeof DEFAULT_WEIGHTS;

/** Standard reducing-balance EMI. */
export function calcEmi(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  const pow = Math.pow(1 + r, months);
  return (principal * r * pow) / (pow - 1);
}

/** Total interest payable over the tenure for a reducing-balance loan. */
export function totalInterest(principal: number, annualRatePct: number, months: number): number {
  const emi = calcEmi(principal, annualRatePct, months);
  return Math.max(0, emi * months - principal);
}

/** Largest principal whose EMI fits within the given monthly capacity. */
export function maxLoanForEmi(monthlyEmiCapacity: number, annualRatePct: number, months: number): number {
  if (monthlyEmiCapacity <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return monthlyEmiCapacity * months;
  const pow = Math.pow(1 + r, months);
  return (monthlyEmiCapacity * (pow - 1)) / (r * pow);
}

export type Financials = {
  monthly_income: number;
  existing_emi: number;
  foir_current_pct: number;
  foir_projected_pct: number;
  disposable_income: number;
  repayment_capacity_monthly: number;
  estimated_emi_at_required: number;
  max_affordable_loan: number;
  dti_current_pct: number;
  ltv_pct: number | null;
};

/** Blended interest rate assumption used for capacity math (conservative unsecured midpoint). */
const CAPACITY_RATE = 12.5;
const CAPACITY_TENURE_MONTHS = 60;

export function computeFinancials(profile: CustomerProfile): Financials {
  const income =
    profile.monthly_net_salary ||
    profile.monthly_gross_salary ||
    profile.avg_monthly_income ||
    (profile.annual_net_profit ? profile.annual_net_profit / 12 : 0) ||
    (profile.annual_turnover ? profile.annual_turnover * 0.15 / 12 : 0);

  const existingEmi = profile.existing_emi || 0;
  const monthlyIncome = Math.max(income, 0);

  // Income considered net of deductions when only gross is known
  const effectiveIncome = profile.monthly_net_salary
    ? profile.monthly_net_salary
    : profile.monthly_gross_salary
      ? profile.monthly_gross_salary * 0.9
      : monthlyIncome;

  const foirCurrent = effectiveIncome > 0 ? ((existingEmi / effectiveIncome) * 100) : 0;

  const requestedEmi = calcEmi(
    profile.required_amount,
    CAPACITY_RATE,
    Math.max(profile.tenure_months, 6)
  );

  const foirProjected =
    effectiveIncome > 0 ? (((existingEmi + requestedEmi) / effectiveIncome) * 100) : 0;

  const disposable = effectiveIncome - existingEmi;
  // Reserve 15% of income for living costs when only income is known
  const capacity = Math.max(0, disposable - effectiveIncome * 0.15);

  const maxLoan = maxLoanForEmi(capacity, CAPACITY_RATE, Math.max(profile.tenure_months, 6));

  const dtiCurrent =
    monthlyIncome > 0 ? ((existingEmi / monthlyIncome) * 100) : 0;

  let ltv: number | null = null;
  if (profile.secured && profile.property?.market_value) {
    ltv = (profile.required_amount / profile.property.market_value) * 100;
  }

  return {
    monthly_income: Math.round(monthlyIncome),
    existing_emi: existingEmi,
    foir_current_pct: Math.round(foirCurrent * 10) / 10,
    foir_projected_pct: Math.round(foirProjected * 10) / 10,
    disposable_income: Math.round(disposable),
    repayment_capacity_monthly: Math.round(capacity),
    estimated_emi_at_required: Math.round(requestedEmi),
    max_affordable_loan: Math.round(maxLoan),
    dti_current_pct: Math.round(dtiCurrent * 10) / 10,
    ltv_pct: ltv !== null ? Math.round(ltv * 10) / 10 : null,
  };
}

export function buildAssumptions(f: Financials, profile: CustomerProfile): string[] {
  const list = [
    `EMI uses the standard reducing-balance formula at an assumed indicative rate of ${CAPACITY_RATE}% p.a. over ${profile.tenure_months} months for capacity planning; each lender's own quoted rate is used for its estimate.`,
    'Monthly income is taken from net salary when available, otherwise gross salary less a 10% deduction assumption, otherwise declared average monthly business income.',
    'Repayment capacity reserves 15% of monthly income for living expenses after existing EMIs.',
  ];
  if (profile.secured && profile.property?.market_value) {
    list.push(
      `LTV is computed against the customer-declared property market value of ₹${profile.property.market_value.toLocaleString('en-IN')}.`
    );
  }
  list.push(
    'Results are a suitability forecast based on published lender criteria — not an approval decision or guarantee.'
  );
  return list;
}

function employmentOf(profile: CustomerProfile): string {
  if (profile.employment_type === 'Government Employee') return 'Government Employee';
  if (profile.employment_type === 'Pensioner') return 'Pensioner';
  return profile.employment_type;
}

function isSelfEmployed(profile: CustomerProfile): boolean {
  return (
    profile.employment_type === 'Self-Employed Professional' ||
    profile.employment_type === 'Business Owner'
  );
}

/** Check a single lender product against the customer profile. */
function evaluateProduct(
  lender: Lender,
  product: LoanProduct,
  profile: CustomerProfile,
  f: Financials
): LenderRecommendation {
  const checks: EligibilityCheck[] = [];
  const reasons: string[] = [];
  const risks: string[] = [];
  const missing: string[] = [];
  let hardFails = 0;

  const push = (
    criterion: string,
    status: 'pass' | 'fail' | 'missing',
    detail: string
  ) => {
    checks.push({ criterion, status, detail });
    if (status === 'fail') hardFails++;
    if (status === 'missing')
      missing.push(`${criterion}: ${detail}`);
  };

  // Age
  if (product.min_age != null && product.max_age != null) {
    if (profile.age < product.min_age || profile.age > product.max_age) {
      push('Age', 'fail', `Lender requires ${product.min_age}-${product.max_age} years; customer is ${profile.age}`);
    } else {
      push('Age', 'pass', `${profile.age} years is within ${product.min_age}-${product.max_age}`);
    }
  } else {
    push('Age', 'missing', 'Not Disclosed');
  }

  // Credit score
  if (product.min_credit_score != null) {
    if (profile.cibil_score < product.min_credit_score) {
      push('Credit Score', 'fail', `Lender requires CIBIL ${product.min_credit_score}+; customer has ${profile.cibil_score}`);
    } else if (profile.cibil_score >= product.min_credit_score + 40) {
      push('Credit Score', 'pass', `CIBIL ${profile.cibil_score} comfortably clears the ${product.min_credit_score}+ requirement`);
      reasons.push(`Strong credit profile: CIBIL ${profile.cibil_score} vs required ${product.min_credit_score}+`);
    } else {
      push('Credit Score', 'pass', `CIBIL ${profile.cibil_score} meets the ${product.min_credit_score}+ requirement (borderline)`);
      risks.push('Credit score is close to the lender cutoff — a small drop could affect the decision');
    }
  } else {
    push('Credit Score', 'missing', 'Not Disclosed');
  }

  // Income
  if (product.min_income_monthly != null) {
    if (f.monthly_income < product.min_income_monthly) {
      push('Minimum Income', 'fail', `Lender requires ₹${product.min_income_monthly.toLocaleString('en-IN')}/month; customer declares ₹${f.monthly_income.toLocaleString('en-IN')}`);
    } else {
      push('Minimum Income', 'pass', `₹${f.monthly_income.toLocaleString('en-IN')}/month clears the ₹${product.min_income_monthly.toLocaleString('en-IN')} requirement`);
    }
  } else {
    push('Minimum Income', 'missing', 'Not Disclosed');
  }

  // Employment type
  if (product.employment_types && product.employment_types.length > 0) {
    const emp = employmentOf(profile);
    // Government employees are salaried for policy purposes
    const empMatches =
      product.employment_types.includes(emp) ||
      (emp === 'Government Employee' && product.employment_types.includes('Salaried')) ||
      (emp === 'Private Employee' && product.employment_types.includes('Salaried')) ||
      (emp === 'Pensioner' && product.employment_types.includes('Salaried'));
    if (empMatches) {
      push('Employment Type', 'pass', `${emp} is accepted`);
    } else {
      push('Employment Type', 'fail', `Lender accepts only: ${product.employment_types.join(', ')}`);
    }
  } else {
    push('Employment Type', 'missing', 'Not Disclosed');
  }

  // Work experience (salaried only)
  if (!isSelfEmployed(profile) && product.min_work_experience_months != null) {
    const exp = profile.total_experience_months || 0;
    if (exp < product.min_work_experience_months) {
      push('Work Experience', 'fail', `Lender requires ${product.min_work_experience_months}+ months total experience; customer has ${exp}`);
    } else {
      push('Work Experience', 'pass', `${exp} months experience meets the ${product.min_work_experience_months}+ month requirement`);
    }
  }

  // Business vintage (self-employed only)
  if (isSelfEmployed(profile)) {
    if (product.min_business_vintage_months != null) {
      const vin = profile.business_vintage_months || 0;
      if (vin < product.min_business_vintage_months) {
        push('Business Vintage', 'fail', `Lender requires ${product.min_business_vintage_months}+ months of business vintage; customer has ${vin}`);
      } else {
        push('Business Vintage', 'pass', `${vin} months vintage meets the ${product.min_business_vintage_months}+ month requirement`);
      }
    } else {
      push('Business Vintage', 'missing', 'Not Disclosed');
    }
  }

  // FOIR
  if (product.max_foir_pct != null) {
    if (f.foir_projected_pct > product.max_foir_pct) {
      push('FOIR', 'fail', `Projected FOIR ${f.foir_projected_pct}% exceeds the lender's ${product.max_foir_pct}% cap`);
      risks.push(`Projected FOIR of ${f.foir_projected_pct}% is above this lender's ${product.max_foir_pct}% policy limit`);
    } else {
      push('FOIR', 'pass', `Projected FOIR ${f.foir_projected_pct}% is within the ${product.max_foir_pct}% cap`);
    }
  } else {
    push('FOIR', 'missing', 'Not Disclosed');
  }

  // Loan amount range
  let amountFits = true;
  if (product.min_amount != null && profile.required_amount < product.min_amount) {
    push('Loan Amount', 'fail', `Minimum ticket size is ₹${product.min_amount.toLocaleString('en-IN')}`);
    amountFits = false;
  } else if (product.max_amount != null && profile.required_amount > product.max_amount) {
    push('Loan Amount', 'fail', `Maximum ticket size is ₹${product.max_amount.toLocaleString('en-IN')}`);
    amountFits = false;
  } else if (product.min_amount == null && product.max_amount == null) {
    push('Loan Amount', 'missing', 'Not Disclosed');
  } else {
    push('Loan Amount', 'pass', `Required amount fits within ₹${(product.min_amount || 0).toLocaleString('en-IN')} - ₹${(product.max_amount || 0).toLocaleString('en-IN')}`);
  }

  // Tenure
  if (product.tenure_min_months != null && product.tenure_max_months != null) {
    if (profile.tenure_months < product.tenure_min_months || profile.tenure_months > product.tenure_max_months) {
      push('Tenure', 'fail', `Lender offers ${product.tenure_min_months}-${product.tenure_max_months} months; customer wants ${profile.tenure_months}`);
    } else {
      push('Tenure', 'pass', `${profile.tenure_months} months is within the ${product.tenure_min_months}-${product.tenure_max_months} month range`);
    }
  } else {
    push('Tenure', 'missing', 'Not Disclosed');
  }

  // Secured / unsecured alignment
  if (product.secured != null) {
    if (product.secured !== profile.secured) {
      push('Security', 'fail', product.secured
        ? 'This is a secured product; the request is unsecured'
        : 'This is an unsecured product; the request is for a secured loan');
    } else {
      push('Security', 'pass', product.secured ? 'Secured request matches secured product' : 'Unsecured request matches unsecured product');
    }
  }

  // LTV for secured
  if (profile.secured && product.max_ltv_pct != null && f.ltv_pct != null) {
    if (f.ltv_pct > product.max_ltv_pct) {
      push('LTV', 'fail', `Requested LTV ${f.ltv_pct}% exceeds the lender's ${product.max_ltv_pct}% maximum`);
      risks.push(`Requested LTV ${f.ltv_pct}% is above the ${product.max_ltv_pct}% maximum — a lower amount or higher down payment would fit`);
    } else {
      push('LTV', 'pass', `Requested LTV ${f.ltv_pct}% is within the ${product.max_ltv_pct}% maximum`);
    }
  }

  // Derogatory credit flags — soft risks (not per-lender data, general risk)
  if (profile.default_or_settlement) {
    risks.push('Customer has a default or settlement history — most lenders will scrutinise this closely or decline');
  }
  if (profile.previous_rejection) {
    risks.push('Customer has a previous loan rejection on record');
  }
  if ((profile.credit_card_utilization_pct || 0) > 80) {
    risks.push(`Credit card utilisation of ${profile.credit_card_utilization_pct}% is very high — paying it down before applying usually helps`);
  }
  if ((profile.recent_inquiries || 0) >= 4) {
    risks.push(`${profile.recent_inquiries} recent credit inquiries may signal credit-hungry behaviour to underwriters`);
  }

  // Eligibility status
  let eligibility: LenderRecommendation['eligibility'];
  if (hardFails > 0) {
    eligibility = 'Not Eligible';
  } else if (missing.length === 0) {
    eligibility = 'Strong Policy Match';
  } else {
    eligibility = 'Potential Policy Match';
  }

  // Max eligible amount: min of policy max, capacity-based max, LTV cap
  let maxEligible = f.max_affordable_loan;
  if (product.max_amount != null) maxEligible = Math.min(maxEligible, product.max_amount);
  if (profile.secured && product.max_ltv_pct != null && profile.property?.market_value) {
    maxEligible = Math.min(
      maxEligible,
      Math.round((profile.property.market_value * product.max_ltv_pct) / 100)
    );
  }
  if (product.min_amount != null) maxEligible = Math.max(maxEligible, 0);
  maxEligible = Math.max(0, Math.round(maxEligible));

  // Estimated rate: mid of range, adjusted for credit strength
  const rateLow = product.interest_min ?? CAPACITY_RATE;
  const rateHigh = product.interest_max ?? CAPACITY_RATE;
  let estimatedRate = (rateLow + rateHigh) / 2;
  const cs = profile.cibil_score;
  if (cs >= 780) estimatedRate = rateLow + (rateHigh - rateLow) * 0.15;
  else if (cs >= 750) estimatedRate = rateLow + (rateHigh - rateLow) * 0.3;
  else if (cs >= 720) estimatedRate = rateLow + (rateHigh - rateLow) * 0.5;
  else if (cs >= 680) estimatedRate = rateLow + (rateHigh - rateLow) * 0.75;
  else estimatedRate = rateHigh;

  const tenure = Math.max(profile.tenure_months, 6);
  const estEmi = calcEmi(Math.min(profile.required_amount, maxEligible || profile.required_amount), estimatedRate, tenure);

  // ---- Suitability score (0-100) ----
  const w = DEFAULT_WEIGHTS;
  const totalChecks = checks.filter(c => c.status !== 'pass').length;
  const sElig = hardFails > 0 ? 0 : Math.max(0, 100 - totalChecks * 15);

  const foirScore = f.foir_projected_pct <= 40 ? 100 : f.foir_projected_pct <= 50 ? 80 : f.foir_projected_pct <= 60 ? 55 : f.foir_projected_pct <= 70 ? 30 : 10;
  const sRepayment = f.monthly_income <= 0 ? 30 : foirScore;

  let sCredit = 50;
  if (product.min_credit_score != null) {
    const margin = profile.cibil_score - product.min_credit_score;
    sCredit = margin >= 60 ? 100 : margin >= 30 ? 80 : margin >= 0 ? 60 : 15;
  } else if (profile.cibil_score >= 750) sCredit = 90;
  else if (profile.cibil_score >= 700) sCredit = 75;
  else if (profile.cibil_score >= 650) sCredit = 55;
  else sCredit = 30;
  if (profile.default_or_settlement) sCredit = Math.min(sCredit, 20);

  const sAmountTenure = amountFits ? 100 : 20;

  const sGeographic = 100;

  const rateSpread = rateHigh - rateLow;
  const sRate = rateSpread > 0 ? Math.round(((rateHigh - estimatedRate) / rateSpread) * 100) : 60;

  const scoreBreakdown = [
    { label: 'Eligibility compatibility', weight: w.eligibility, score: sElig },
    { label: 'Income & repayment capacity', weight: w.repayment, score: sRepayment },
    { label: 'Credit profile compatibility', weight: w.credit, score: sCredit },
    { label: 'Loan amount & tenure fit', weight: w.amountTenure, score: sAmountTenure },
    { label: 'Geographic compatibility', weight: w.geographic, score: sGeographic },
    { label: 'Interest rate competitiveness', weight: w.rate, score: sRate },
  ];
  const suitability = Math.round(
    scoreBreakdown.reduce((sum, b) => sum + b.weight * b.score, 0)
  );

  // Reasons
  if (eligibility !== 'Not Eligible') {
    if (rateLow <= 11) reasons.push(`Competitive rates starting at ${rateLow}% p.a.`);
    if (product.processing_fee_pct != null && product.processing_fee_pct <= 0.5)
      reasons.push(`Low processing fee at ${product.processing_fee_pct}%`);
    if (product.max_amount != null && product.max_amount >= profile.required_amount)
      reasons.push('Required loan amount fits comfortably within this lender\'s ticket size');
    if (profile.secured && product.max_ltv_pct != null && product.max_ltv_pct >= 85)
      reasons.push(`High LTV allowance of up to ${product.max_ltv_pct}%`);
    if (product.verification_status === 'Verified')
      reasons.push('Policy recently verified against the official source');
    if (reasons.length === 0)
      reasons.push('Customer profile meets all of this lender\'s published criteria');
  }

  // Documents
  const documents: string[] = ['KYC documents (Aadhaar, PAN)', 'Address proof'];
  if (!isSelfEmployed(profile)) {
    documents.push('Latest 3 salary slips', '6 months salary account bank statement');
    if (profile.employment_type === 'Government Employee') documents.push('Employer ID / government service certificate');
  } else {
    documents.push('2 years ITR with computation', '12 months business bank statement', 'Business proof (GST / trade licence)');
    if (profile.gst_registered) documents.push('GST returns (12 months)');
  }
  if (profile.secured) {
    documents.push('Property title documents', 'Property valuation report (arranged by lender)');
  }
  if (profile.is_balance_transfer) {
    documents.push('Existing loan statement / foreclosure letter', 'Loan account details of current lender');
  }

  const missingInfo = missing.map(m => m.replace(': Not Disclosed', ' — not disclosed publicly'));

  return {
    lender,
    product,
    eligibility,
    checks,
    suitability_score: hardFails > 0 ? Math.min(suitability, 35) : suitability,
    score_breakdown: scoreBreakdown,
    estimated_rate: Math.round(estimatedRate * 100) / 100,
    estimated_emi: Math.round(estEmi),
    max_eligible_amount: maxEligible,
    required_amount_fits: amountFits,
    reasons,
    risks,
    missing_info: missingInfo,
    documents,
  };
}

/** Run the full forecast: match profile against all active lender products for the chosen loan type. */
export function runForecast(
  profile: CustomerProfile,
  lenders: Lender[],
  products: LoanProduct[]
): { result: Omit<import('./types').ForecastResult, 'saved_id'>; financials: Financials } {
  const financials = computeFinancials(profile);
  const activeLenderIds = new Set(lenders.filter(l => l.is_active).map(l => l.id));

  const matching = products
    .filter(p => p.is_active && activeLenderIds.has(p.lender_id))
    .filter(p => p.product_name === profile.loan_type)
    .map(p => {
      const lender = lenders.find(l => l.id === p.lender_id)!;
      return evaluateProduct(lender, p, profile, financials);
    });

  matching.sort((a, b) => {
    const order = { 'Strong Policy Match': 0, 'Potential Policy Match': 1, 'Manual Verification Required': 2, 'Not Eligible': 3 };
    if (order[a.eligibility] !== order[b.eligibility])
      return order[a.eligibility] - order[b.eligibility];
    return b.suitability_score - a.suitability_score;
  });

  const eligible = matching.filter(m => m.eligibility !== 'Not Eligible');
  const notEligible = matching.filter(m => m.eligibility === 'Not Eligible');

  const result = {
    summary: {
      required_amount: profile.required_amount,
      monthly_income: financials.monthly_income,
      cibil: profile.cibil_score,
      existing_emi: financials.existing_emi,
      foir_current: financials.foir_current_pct,
      foir_projected: financials.foir_projected_pct,
      repayment_capacity_monthly: financials.repayment_capacity_monthly,
      estimated_emi_at_required: financials.estimated_emi_at_required,
      max_affordable_loan: financials.max_affordable_loan,
      disposable_income: financials.disposable_income,
      dti_current: financials.dti_current_pct,
      ltv_pct: financials.ltv_pct,
    },
    assumptions: buildAssumptions(financials, profile),
    recommendations: eligible,
    rejected_count: notEligible.length,
    manual_review_count: matching.filter(m => m.eligibility === 'Manual Verification Required').length,
    approval_probability_note:
      'Approval probability not yet available. This assessment is based on published eligibility criteria and lender suitability. A validated approval model requires historical application outcomes, which are not yet collected.',
  };

  return { result, financials };
}
