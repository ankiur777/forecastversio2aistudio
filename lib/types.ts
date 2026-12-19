export type ScoreBucket =
  | 'Not Disclosed'
  | 'Poor'
  | 'Fair'
  | 'Good'
  | 'Excellent';

export type Lender = {
  id: string;
  legal_name: string;
  brand_name: string;
  category:
    | 'Public Sector Bank'
    | 'Private Bank'
    | 'Small Finance Bank'
    | 'NBFC'
    | 'Housing Finance Company';
  rbi_status: string | null;
  website: string | null;
  is_active: boolean;
  created_at?: string;
};

export type LoanProduct = {
  id: string;
  lender_id: string;
  product_name: string;
  min_amount: number | null;
  max_amount: number | null;
  interest_min: number | null;
  interest_max: number | null;
  tenure_min_months: number | null;
  tenure_max_months: number | null;
  processing_fee_pct: number | null;
  min_income_monthly: number | null;
  min_credit_score: number | null;
  min_age: number | null;
  max_age: number | null;
  employment_types: string[] | null;
  min_work_experience_months: number | null;
  min_business_vintage_months: number | null;
  max_foir_pct: number | null;
  secured: boolean | null;
  max_ltv_pct: number | null;
  official_application_url: string | null;
  url_last_verified: string | null;
  last_verified_at: string | null;
  verification_status: string | null;
  data_source: string | null;
  is_active: boolean;
};

export type CustomerProfile = {
  // Step 1
  customer_name: string;
  age: number;
  mobile: string;
  state: string;
  city: string;
  pincode: string;
  loan_type: string;
  // Step 2
  required_amount: number;
  tenure_months: number;
  purpose: string;
  max_affordable_emi: number | null;
  is_balance_transfer: boolean;
  secured: boolean;
  // Step 3
  employment_type:
    | 'Salaried'
    | 'Self-Employed Professional'
    | 'Business Owner'
    | 'Government Employee'
    | 'Private Employee'
    | 'Pensioner';
  monthly_gross_salary?: number | null;
  monthly_net_salary?: number | null;
  company_name?: string | null;
  employer_category?: string | null;
  total_experience_months?: number | null;
  current_company_experience_months?: number | null;
  salary_account_bank?: string | null;
  business_name?: string | null;
  business_type?: string | null;
  business_vintage_months?: number | null;
  annual_turnover?: number | null;
  annual_net_profit?: number | null;
  avg_monthly_income?: number | null;
  itr_filed?: boolean | null;
  gst_registered?: boolean | null;
  monthly_banking_turnover?: number | null;
  // Step 4
  cibil_score: number;
  experian_score?: number | null;
  equifax_score?: number | null;
  crif_score?: number | null;
  existing_emi: number;
  total_outstanding_loans?: number | null;
  credit_card_outstanding?: number | null;
  credit_card_utilization_pct?: number | null;
  previous_rejection?: boolean | null;
  default_or_settlement?: boolean | null;
  recent_inquiries?: number | null;
  // Step 5
  property?: {
    location?: string | null;
    property_type?: string | null;
    market_value?: number | null;
    ownership_status?: string | null;
    existing_loan_on_property?: number | null;
    documentation_status?: string | null;
    requested_ltv_pct?: number | null;
  } | null;
};

export type EligibilityCheck = {
  criterion: string;
  status: 'pass' | 'fail' | 'missing';
  detail: string;
};

export type LenderRecommendation = {
  lender: Lender;
  product: LoanProduct;
  eligibility: 'Strong Policy Match' | 'Potential Policy Match' | 'Manual Verification Required' | 'Not Eligible';
  checks: EligibilityCheck[];
  suitability_score: number;
  score_breakdown: { label: string; weight: number; score: number }[];
  estimated_rate: number;
  estimated_emi: number;
  max_eligible_amount: number;
  required_amount_fits: boolean;
  reasons: string[];
  risks: string[];
  missing_info: string[];
  documents: string[];
};

export type ForecastResult = {
  summary: {
    required_amount: number;
    monthly_income: number;
    cibil: number;
    existing_emi: number;
    foir_current: number;
    foir_projected: number;
    repayment_capacity_monthly: number;
    estimated_emi_at_required: number;
    max_affordable_loan: number;
    disposable_income: number;
    dti_current: number;
    ltv_pct: number | null;
  };
  assumptions: string[];
  recommendations: LenderRecommendation[];
  rejected_count: number;
  manual_review_count: number;
  approval_probability_note: string;
  saved_id?: string;
  created_at?: string;
};

export type ForecastRecord = ForecastResult & {
  id: string;
  customer_name: string;
  customer_age: number;
  mobile: string;
  loan_type: string;
  state: string;
  city: string;
};
