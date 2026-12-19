'use client';

import { useMemo, useState } from 'react';
import type { CustomerProfile } from './types';
import { SECURED_PRODUCTS } from './products';

export type FormErrors = Record<string, string>;

export const emptyProfile: CustomerProfile = {
  customer_name: '',
  age: 28,
  mobile: '',
  state: '',
  city: '',
  pincode: '',
  loan_type: 'Personal Loan',
  required_amount: 500000,
  tenure_months: 60,
  purpose: '',
  max_affordable_emi: null,
  is_balance_transfer: false,
  secured: false,
  employment_type: 'Salaried',
  monthly_gross_salary: null,
  monthly_net_salary: null,
  company_name: '',
  employer_category: '',
  total_experience_months: null,
  current_company_experience_months: null,
  salary_account_bank: '',
  business_name: '',
  business_type: '',
  business_vintage_months: null,
  annual_turnover: null,
  annual_net_profit: null,
  avg_monthly_income: null,
  itr_filed: null,
  gst_registered: null,
  monthly_banking_turnover: null,
  cibil_score: 750,
  experian_score: null,
  equifax_score: null,
  crif_score: null,
  existing_emi: 0,
  total_outstanding_loans: null,
  credit_card_outstanding: null,
  credit_card_utilization_pct: null,
  previous_rejection: false,
  default_or_settlement: false,
  recent_inquiries: 0,
  property: null,
};

export function useFormState() {
  const [profile, setProfile] = useState<CustomerProfile>(emptyProfile);

  const set = <K extends keyof CustomerProfile>(key: K, value: CustomerProfile[K]) =>
    setProfile(p => ({ ...p, [key]: value }));

  const isSecuredProduct = useMemo(
    () => SECURED_PRODUCTS.has(profile.loan_type),
    [profile.loan_type]
  );

  const isSalaried = useMemo(
    () => ['Salaried', 'Government Employee', 'Private Employee'].includes(profile.employment_type),
    [profile.employment_type]
  );

  return { profile, set, setProfile, isSecuredProduct, isSalaried };
}

export function validateStep(step: number, p: CustomerProfile, isSecured: boolean): FormErrors {
  const e: FormErrors = {};
  if (step === 0) {
    if (!p.customer_name.trim()) e.customer_name = 'Customer name is required';
    if (!p.age || p.age < 18 || p.age > 85) e.age = 'Enter a valid age between 18 and 85';
    if (!/^[6-9]\d{9}$/.test(p.mobile)) e.mobile = 'Enter a valid 10-digit Indian mobile number';
    if (!p.state.trim()) e.state = 'State is required';
    if (!p.city.trim()) e.city = 'City is required';
    if (!/^\d{6}$/.test(p.pincode)) e.pincode = 'Enter a valid 6-digit PIN code';
  }
  if (step === 1) {
    if (!p.required_amount || p.required_amount < 1000)
      e.required_amount = 'Enter the required loan amount (minimum ₹1,000)';
    if (!p.tenure_months || p.tenure_months < 3 || p.tenure_months > 360)
      e.tenure_months = 'Tenure must be between 3 and 360 months';
    if (p.max_affordable_emi != null && p.max_affordable_emi < 0)
      e.max_affordable_emi = 'Maximum affordable EMI cannot be negative';
  }
  if (step === 2) {
    const salaried = ['Salaried', 'Government Employee', 'Private Employee'].includes(p.employment_type);
    if (salaried) {
      const gross = p.monthly_gross_salary || 0;
      const net = p.monthly_net_salary || 0;
      if (gross <= 0 && net <= 0) e.monthly_gross_salary = 'Enter monthly gross or net salary';
      if (gross > 0 && net > 0 && net > gross)
        e.monthly_net_salary = 'Net salary cannot exceed gross salary';
    } else {
      if (!p.avg_monthly_income && !p.annual_net_profit && !p.annual_turnover)
        e.avg_monthly_income = 'Enter average monthly income, annual profit or turnover';
      if (p.annual_net_profit && p.annual_turnover && p.annual_net_profit > p.annual_turnover)
        e.annual_net_profit = 'Net profit cannot exceed turnover';
    }
  }
  if (step === 3) {
    if (!p.cibil_score || p.cibil_score < 300 || p.cibil_score > 900)
      e.cibil_score = 'Enter a valid CIBIL score between 300 and 900';
    if (p.existing_emi < 0) e.existing_emi = 'Existing EMI cannot be negative';
    if (p.credit_card_utilization_pct != null && (p.credit_card_utilization_pct < 0 || p.credit_card_utilization_pct > 100))
      e.credit_card_utilization_pct = 'Utilisation must be between 0 and 100';
    if (p.recent_inquiries != null && p.recent_inquiries < 0)
      e.recent_inquiries = 'Recent inquiries cannot be negative';
  }
  if (step === 4 && isSecured) {
    if (p.property?.market_value != null && p.property.market_value <= 0)
      e.property_market_value = 'Market value must be greater than zero';
  }
  return e;
}
