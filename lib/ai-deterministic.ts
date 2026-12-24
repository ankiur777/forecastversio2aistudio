import type { AiPriorityLevel, NlSearchFilterSpec } from './ai-types';
import { DEFAULT_DOCUMENT_CHECKLISTS, resolveChecklistCategory } from './document-extraction';
import type { CustomerProfile } from './types';

export type MinimalLeadForScoring = {
  id: string;
  customer_name: string;
  loan_category: string;
  required_loan_amount: number;
  monthly_income: number | null;
  cibil_score: number | null;
  priority: string;
  status: string;
  lead_source: string;
  next_follow_up_date: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  calls_count?: number;
  positive_calls_count?: number;
  docs_count?: number;
  pending_reminders?: number;
};

const HOT_STATUSES = new Set([
  'Interested',
  'Documents Received',
  'Eligibility Checked',
  'Bank Recommended',
  'Application Submitted',
  'Login Completed',
  'Under Bank Processing',
  'Sanctioned',
  'Disbursement Pending',
]);

const COLD_STATUSES = new Set(['Not Interested', 'Rejected']);
const HIGH_INTENT_SOURCES = new Set(['Referral', 'Existing Customer', 'Partner Reference', 'Website', 'WhatsApp']);

export function computeBaselineLeadPriority(lead: MinimalLeadForScoring): {
  priority: AiPriorityLevel;
  score: number;
  signals: string[];
  fallbackAction: string;
} {
  let score = 35;
  const signals: string[] = [];

  if (COLD_STATUSES.has(lead.status)) {
    return {
      priority: 'Cold',
      score: 10,
      signals: [`Status: ${lead.status}`],
      fallbackAction: 'Close or re-engage only after a cooling-off period if customer asks.',
    };
  }

  if (HOT_STATUSES.has(lead.status)) {
    score += 25;
    signals.push(`Active stage: ${lead.status}`);
  } else if (lead.status === 'Documents Pending' || lead.status === 'Follow-up Required') {
    score += 15;
    signals.push(`Needs follow-up: ${lead.status}`);
  }

  if (lead.priority === 'Urgent' || lead.priority === 'Hot') {
    score += 12;
    signals.push(`CRM priority: ${lead.priority}`);
  } else if (lead.priority === 'Cold') {
    score -= 10;
    signals.push('Marked Cold in CRM');
  }

  const amt = Number(lead.required_loan_amount || 0);
  if (amt >= 2500000) {
    score += 12;
    signals.push(`High ticket: ₹${amt.toLocaleString('en-IN')}`);
  } else if (amt >= 500000) {
    score += 7;
    signals.push(`Mid ticket: ₹${amt.toLocaleString('en-IN')}`);
  }

  if (lead.cibil_score != null) {
    if (lead.cibil_score >= 750) {
      score += 12;
      signals.push(`Strong CIBIL (${lead.cibil_score})`);
    } else if (lead.cibil_score >= 700) {
      score += 6;
      signals.push(`Good CIBIL (${lead.cibil_score})`);
    } else if (lead.cibil_score < 650) {
      score -= 12;
      signals.push(`Low CIBIL (${lead.cibil_score})`);
    }
  } else {
    signals.push('CIBIL not captured');
  }

  if (lead.monthly_income != null && lead.monthly_income >= 50000) {
    score += 8;
    signals.push(`Income ₹${Number(lead.monthly_income).toLocaleString('en-IN')}/mo`);
  } else if (lead.monthly_income == null) {
    signals.push('Income missing');
  }

  if (HIGH_INTENT_SOURCES.has(lead.lead_source)) {
    score += 6;
    signals.push(`Source: ${lead.lead_source}`);
  }

  if ((lead.positive_calls_count || 0) > 0) {
    score += 10;
    signals.push(`${lead.positive_calls_count} interested/connected call(s)`);
  } else if ((lead.calls_count || 0) > 0) {
    score += 4;
    signals.push(`${lead.calls_count} call(s) logged`);
  }

  if ((lead.docs_count || 0) >= 2) {
    score += 10;
    signals.push(`${lead.docs_count} document(s) uploaded`);
  } else if ((lead.docs_count || 0) === 0 && lead.status === 'Documents Pending') {
    signals.push('0 documents uploaded');
  }

  const today = new Date().toISOString().slice(0, 10);
  if (lead.next_follow_up_date && lead.next_follow_up_date <= today) {
    score += 6;
    signals.push(`Follow-up due (${lead.next_follow_up_date})`);
  }

  const bounded = Math.max(0, Math.min(100, Math.round(score)));
  const priority: AiPriorityLevel = bounded >= 68 ? 'Hot' : bounded >= 42 ? 'Warm' : 'Cold';

  let fallbackAction = 'Schedule a discovery call to capture income, CIBIL, and documents.';
  if (lead.status === 'Documents Pending' || ((lead.docs_count || 0) === 0 && priority === 'Hot')) {
    fallbackAction = 'Send a document checklist reminder and confirm collection timeline today.';
  } else if (lead.status === 'Eligibility Checked' || lead.status === 'Bank Recommended') {
    fallbackAction = 'Review matched lenders with the customer and initiate bank login.';
  } else if (lead.next_follow_up_date && lead.next_follow_up_date <= today) {
    fallbackAction = 'Complete today’s scheduled follow-up call and log outcome.';
  } else if (priority === 'Cold') {
    fallbackAction = 'Send a concise check-in message to confirm if the requirement is still active.';
  }

  return { priority, score: bounded, signals: signals.slice(0, 5), fallbackAction };
}

export function buildCustomerProfileFromLead(lead: {
  customer_name?: string | null;
  mobile?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  loan_category?: string | null;
  required_loan_amount?: number | null;
  employment_type?: string | null;
  monthly_income?: number | null;
  cibil_score?: number | null;
}, overrides?: {
  age?: number;
  tenure_months?: number;
  existing_emi?: number;
  property_market_value?: number;
  cibil_score?: number;
  monthly_income?: number;
  required_amount?: number;
}): { profile: CustomerProfile; missingFields: string[] } {
  const loanType = lead.loan_category || 'Personal Loan';
  const secured = ['Home Loan', 'Home Loan Top-up', 'Loan Against Property', 'Mortgage Loan'].includes(loanType);
  const rawEmp = (lead.employment_type || 'Salaried') as CustomerProfile['employment_type'];
  const validEmp: CustomerProfile['employment_type'][] = [
    'Salaried',
    'Self-Employed Professional',
    'Business Owner',
    'Government Employee',
    'Private Employee',
    'Pensioner',
  ];
  const employmentType: CustomerProfile['employment_type'] = validEmp.includes(rawEmp) ? rawEmp : 'Salaried';
  const isSalaried = ['Salaried', 'Government Employee', 'Private Employee', 'Pensioner'].includes(employmentType);

  const missingFields: string[] = [];
  const incomeVal = Number(overrides?.monthly_income ?? lead.monthly_income ?? 0);
  const cibilVal = Number(overrides?.cibil_score ?? lead.cibil_score ?? 0);
  const amtVal = Number(overrides?.required_amount ?? lead.required_loan_amount ?? 0);
  const ageVal = Number(overrides?.age ?? 35);
  const existingEmi = Math.max(0, Number(overrides?.existing_emi ?? 0));
  const tenure = Math.max(6, Number(overrides?.tenure_months ?? (secured ? 180 : 60)));

  if (!incomeVal) missingFields.push('Monthly income');
  if (!cibilVal) missingFields.push('CIBIL score (used 0 when missing)');
  if (!amtVal) missingFields.push('Required loan amount');
  if (overrides?.age === undefined) missingFields.push('Applicant age (default 35 used for estimate)');
  if (overrides?.existing_emi === undefined) missingFields.push('Existing EMI obligations (not stored on lead record)');
  if (secured && !overrides?.property_market_value) missingFields.push('Property market value (needed for LTV)');

  const profile: CustomerProfile = {
    customer_name: lead.customer_name || 'Customer',
    age: ageVal >= 18 && ageVal <= 85 ? ageVal : 35,
    mobile: lead.mobile || '',
    state: lead.state || '',
    city: lead.city || '',
    pincode: lead.pincode || '',
    loan_type: loanType === 'Mortgage Loan' ? 'Loan Against Property' : loanType,
    required_amount: amtVal,
    tenure_months: tenure,
    purpose: loanType,
    max_affordable_emi: null,
    is_balance_transfer: loanType === 'Loan Balance Transfer',
    secured,
    employment_type: employmentType,
    monthly_net_salary: isSalaried ? incomeVal || null : null,
    avg_monthly_income: !isSalaried ? incomeVal || null : null,
    cibil_score: cibilVal,
    existing_emi: existingEmi,
    property:
      secured && overrides?.property_market_value
        ? { market_value: Number(overrides.property_market_value) }
        : null,
  };

  return { profile, missingFields };
}

export function getMissingChecklistDocuments(
  loanCategory: string,
  uploadedCategories: string[]
): string[] {
  const checklistKey = resolveChecklistCategory(loanCategory);
  const mandatory = DEFAULT_DOCUMENT_CHECKLISTS[checklistKey]?.mandatory || [];
  const lowerUploaded = uploadedCategories.map((c) => c.toLowerCase());
  return mandatory.filter((reqDoc) => {
    const reqLower = reqDoc.toLowerCase();
    const keywords = reqLower
      .replace(/[()/,.-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['the', 'and', 'last', 'months', 'years', 'for', 'with'].includes(w));
    return !lowerUploaded.some((up) => keywords.some((kw) => up.includes(kw)));
  });
}

const VALID_PRIORITIES = new Set(['Hot', 'Warm', 'Cold', 'Urgent']);
const VALID_PERIODS = new Set(['today', 'this_week', 'this_month', 'last_month', 'all']);
const VALID_DUE = new Set(['today', 'overdue', 'upcoming']);

export function sanitizeNlSearchFilterSpec(raw: Partial<NlSearchFilterSpec>): NlSearchFilterSpec {
  const entity: 'leads' | 'applications' = raw.entity === 'applications' ? 'applications' : 'leads';
  const spec: NlSearchFilterSpec = {
    entity,
    limit: Math.max(1, Math.min(50, Number(raw.limit) || 25)),
  };

  if (typeof raw.created_period === 'string' && VALID_PERIODS.has(raw.created_period)) {
    spec.created_period = raw.created_period as NlSearchFilterSpec['created_period'];
  }
  if (typeof raw.priority === 'string' && VALID_PRIORITIES.has(raw.priority)) {
    spec.priority = raw.priority as NlSearchFilterSpec['priority'];
  }
  if (typeof raw.loan_category === 'string' && raw.loan_category.trim()) {
    spec.loan_category = raw.loan_category.trim().slice(0, 60);
  }
  if (typeof raw.status === 'string' && raw.status.trim()) {
    spec.status = raw.status.trim().slice(0, 60);
  }
  if (raw.pending_documents === true) spec.pending_documents = true;
  if (raw.assigned_to_me === true) spec.assigned_to_me = true;
  if (typeof raw.pending_days_gt === 'number' && Number.isFinite(raw.pending_days_gt) && raw.pending_days_gt > 0) {
    spec.pending_days_gt = Math.min(365, Math.round(raw.pending_days_gt));
  }
  if (typeof raw.followups_due === 'string' && VALID_DUE.has(raw.followups_due)) {
    spec.followups_due = raw.followups_due as NlSearchFilterSpec['followups_due'];
  }
  if (typeof raw.search_text === 'string' && raw.search_text.trim()) {
    spec.search_text = raw.search_text.replace(/[,()*%]/g, ' ').trim().slice(0, 60);
  }
  return spec;
}
