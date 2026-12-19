import { getSupabase } from './supabase';
import { SECURED_PRODUCTS } from './products';
import type { CustomerProfile } from './types';

export const CHECKLIST_LOAN_CATEGORIES = [
  'Home Loan',
  'Personal Loan',
  'Business Loan',
  'Loan Against Property',
  'Mortgage Loan',
] as const;

export type ChecklistLoanCategory = (typeof CHECKLIST_LOAN_CATEGORIES)[number];

export type DocumentChecklist = {
  mandatory: string[];
  optional: string[];
};

export type DocumentChecklistsConfig = Record<string, DocumentChecklist>;

export type DocumentRetentionPolicy = {
  retention_days: number;
  auto_delete_notice: string;
};

export const DEFAULT_RETENTION_POLICY: DocumentRetentionPolicy = {
  retention_days: 90,
  auto_delete_notice:
    'Uploaded documents are stored privately for loan eligibility assessment and retained for up to 90 days unless linked to an active loan application or deleted earlier by the customer or admin.',
};

export const DEFAULT_DOCUMENT_CHECKLISTS: DocumentChecklistsConfig = {
  'Home Loan': {
    mandatory: [
      'PAN Card',
      'Aadhaar Card',
      'Salary Slips (last 3 months)',
      'Bank Statements (last 6 months)',
      'Form 16 / ITR (last 2 years)',
      'Property Documents (Sale Agreement / Title Deed)',
    ],
    optional: [
      'Existing Loan Statements',
      'Employment ID / Appointment Letter',
      'Approved Building Plan / NOC',
      'Co-applicant KYC & Income Proof',
    ],
  },
  'Personal Loan': {
    mandatory: [
      'PAN Card',
      'Aadhaar Card',
      'Salary Slips (last 3 months)',
      'Bank Statements (last 3-6 months)',
    ],
    optional: [
      'Employment Details / Offer Letter',
      'Existing Loan Statements',
      'Form 16',
      'Address Proof (if different from Aadhaar)',
    ],
  },
  'Business Loan': {
    mandatory: [
      'PAN Card',
      'Aadhaar Card',
      'Business Registration Proof (Udyam / Incorporation / Shop Act)',
      'GST Returns (last 12 months)',
      'ITR (last 2 years)',
      'Bank Statements (last 12 months)',
    ],
    optional: [
      'Balance Sheet (last 2 years)',
      'Profit & Loss Statement (last 2 years)',
      'Existing Loan Statements',
      'Office / Business Premise Proof',
    ],
  },
  'Loan Against Property': {
    mandatory: [
      'PAN Card',
      'Aadhaar Card',
      'Income Proof (Salary Slips or ITR)',
      'Bank Statements (last 6-12 months)',
      'Property Ownership Documents (Title Deed / Chain of Agreements)',
    ],
    optional: [
      'Existing Loan Statements',
      'Property Tax Receipts & Electricity Bill',
      'Sanctioned Building Plan / Occupancy Certificate',
      'GST Returns / Business Financials (if self-employed)',
    ],
  },
  'Mortgage Loan': {
    mandatory: [
      'PAN Card',
      'Aadhaar Card',
      'Income Proof (Salary Slips or ITR)',
      'Bank Statements (last 6 months)',
      'Property Documents (Ownership / Valuation Papers)',
    ],
    optional: [
      'Existing Loan Statements',
      'Property Tax Receipts',
      'Encumbrance Certificate',
      'Business Registration & Financials (if self-employed)',
    ],
  },
};

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_UPLOAD_FILES = 10;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file

/**
 * Maps any product in the existing app to its closest configurable checklist category.
 */
export function resolveChecklistCategory(loanType: string): ChecklistLoanCategory {
  if (CHECKLIST_LOAN_CATEGORIES.includes(loanType as ChecklistLoanCategory)) {
    return loanType as ChecklistLoanCategory;
  }
  if (loanType === 'Home Loan Top-up') return 'Home Loan';
  if (['MSME Loan', 'Working Capital Loan', 'Cash Credit', 'Overdraft', 'Business Loan Top-up'].includes(loanType)) {
    return 'Business Loan';
  }
  if (loanType === 'Loan Balance Transfer') return 'Loan Against Property';
  return 'Personal Loan';
}

/**
 * Maps a checklist category back to an existing lender-matching product name
 * so the existing forecasting engine and bank database remain completely unchanged.
 */
export function mapChecklistCategoryToForecastProduct(category: string): {
  product: string;
  note: string | null;
} {
  if (category === 'Mortgage Loan') {
    return {
      product: 'Loan Against Property',
      note: 'Mortgage Loan checklist applied. For lender matching, this profile is mapped to "Loan Against Property" (secured) in the existing bank policy database.',
    };
  }
  return { product: category, note: null };
}

export async function loadDocumentChecklists(): Promise<DocumentChecklistsConfig> {
  const supabase = getSupabase();
  if (!supabase) return cloneChecklists(DEFAULT_DOCUMENT_CHECKLISTS);
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'document_checklists')
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object') {
      return cloneChecklists(DEFAULT_DOCUMENT_CHECKLISTS);
    }
    const stored = data.value as Partial<DocumentChecklistsConfig>;
    const merged = cloneChecklists(DEFAULT_DOCUMENT_CHECKLISTS);
    for (const [k, v] of Object.entries(stored)) {
      if (v && Array.isArray(v.mandatory) && Array.isArray(v.optional)) {
        merged[k] = {
          mandatory: v.mandatory.filter((item): item is string => typeof item === 'string' && item.trim().length > 0),
          optional: v.optional.filter((item): item is string => typeof item === 'string' && item.trim().length > 0),
        };
      }
    }
    return merged;
  } catch {
    return cloneChecklists(DEFAULT_DOCUMENT_CHECKLISTS);
  }
}

export async function saveDocumentChecklists(config: DocumentChecklistsConfig): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Database not configured');
  const { error } = await supabase
    .from('app_settings')
    .upsert(
      { key: 'document_checklists', value: config, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}

export async function loadRetentionPolicy(): Promise<DocumentRetentionPolicy> {
  const supabase = getSupabase();
  if (!supabase) return { ...DEFAULT_RETENTION_POLICY };
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'document_retention_policy')
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object') {
      return { ...DEFAULT_RETENTION_POLICY };
    }
    const v = data.value as Partial<DocumentRetentionPolicy>;
    return {
      retention_days:
        typeof v.retention_days === 'number' && v.retention_days >= 1 && v.retention_days <= 3650
          ? Math.round(v.retention_days)
          : DEFAULT_RETENTION_POLICY.retention_days,
      auto_delete_notice:
        typeof v.auto_delete_notice === 'string' && v.auto_delete_notice.trim().length > 0
          ? v.auto_delete_notice.trim()
          : DEFAULT_RETENTION_POLICY.auto_delete_notice,
    };
  } catch {
    return { ...DEFAULT_RETENTION_POLICY };
  }
}

export async function saveRetentionPolicy(policy: DocumentRetentionPolicy): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Database not configured');
  const { error } = await supabase
    .from('app_settings')
    .upsert(
      { key: 'document_retention_policy', value: policy, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}

function cloneChecklists(src: DocumentChecklistsConfig): DocumentChecklistsConfig {
  const out: DocumentChecklistsConfig = {};
  for (const [k, v] of Object.entries(src)) {
    out[k] = { mandatory: [...v.mandatory], optional: [...v.optional] };
  }
  return out;
}

/**
 * Security masking utilities — never display or retain unmasked sensitive government IDs or bank numbers.
 */
export function maskPan(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  if (cleaned.length < 6) return 'XXXXXX';
  const last4 = cleaned.slice(-4);
  return `${'X'.repeat(Math.max(cleaned.length - 4, 6))}${last4}`;
}

export function maskAadhaar(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function maskAccountNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, '');
  if (cleaned.length < 4) return 'XXXXXX';
  return `${'X'.repeat(Math.min(Math.max(cleaned.length - 4, 4), 10))}${cleaned.slice(-4)}`;
}

export function redactSensitiveInline(text: string): string {
  // Mask raw 10-char PAN patterns (ABCDE1234F)
  let out = text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, m => `XXXXXX${m.slice(-4).toUpperCase()}`);
  // Mask raw 12-digit Aadhaar patterns (with optional spaces/dashes)
  out = out.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, m => {
    const digits = m.replace(/\D/g, '');
    return `XXXX XXXX ${digits.slice(-4)}`;
  });
  return out;
}

export function ageFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const trimmed = dob.trim();
  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    year = parsed.getFullYear();
    month = parsed.getMonth() + 1;
    day = parsed.getDate();
  }

  if (!year || !month || !day || year < 1920 || year > new Date().getFullYear()) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) age--;
  if (age < 18 || age > 85) return null;
  return age;
}

export function safeStorageFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

export type FieldSourceStatus = 'extracted' | 'manual' | 'missing' | 'conflict' | 'verified';

export type FieldStatusMap = Partial<Record<string, FieldSourceStatus>>;

export type ExtractionConflict = {
  field: string;
  label: string;
  values: {
    value: string;
    source_document: string;
  }[];
  note?: string | null;
};

export type ExtractedDocumentSummary = {
  file_name: string;
  detected_type: string;
  summary: string;
  confidence: 'high' | 'medium' | 'low';
};

export type ExtractedFields = {
  customer_name: string | null;
  date_of_birth: string | null;
  mobile: string | null;
  state: string | null;
  city: string | null;
  pincode: string | null;
  pan_masked: string | null;
  aadhaar_masked: string | null;
  employment_type: string | null;
  company_name: string | null;
  business_name: string | null;
  business_type: string | null;
  monthly_net_salary: number | null;
  monthly_gross_salary: number | null;
  annual_income: number | null;
  business_turnover: number | null;
  net_profit: number | null;
  monthly_banking_turnover: number | null;
  salary_account_bank: string | null;
  bank_account_masked: string | null;
  bank_transaction_summary: string | null;
  existing_emi: number | null;
  total_outstanding_loans: number | null;
  itr_filed: boolean | null;
  gst_registered: boolean | null;
  total_experience_months: number | null;
  business_vintage_months: number | null;
  cibil_score: number | null;
  property_location: string | null;
  property_type: string | null;
  property_market_value: number | null;
  property_ownership_status: string | null;
  existing_loan_on_property: number | null;
  property_documentation_status: string | null;
};

export type DocumentExtractionResponse = {
  loan_category: string;
  extracted_fields: ExtractedFields;
  documents: ExtractedDocumentSummary[];
  conflicts: ExtractionConflict[];
  missing_mandatory_documents: string[];
  verification_notes: string[];
};

export type UploadedDocumentRecord = {
  id?: string;
  file_name: string;
  category: string;
  storage_path?: string;
  uploaded_at: string;
  size_bytes: number;
};

const VALID_EMPLOYMENT_TYPES: CustomerProfile['employment_type'][] = [
  'Salaried',
  'Self-Employed Professional',
  'Business Owner',
  'Government Employee',
  'Private Employee',
  'Pensioner',
];

function normalizeEmploymentType(raw: string | null): CustomerProfile['employment_type'] | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const exact = VALID_EMPLOYMENT_TYPES.find(t => t.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('govt') || lower.includes('government') || lower.includes('psu')) return 'Government Employee';
  if (lower.includes('private') || lower.includes('corporate') || lower.includes('mnc')) return 'Private Employee';
  if (lower.includes('salaried') || lower.includes('employee')) return 'Salaried';
  if (lower.includes('doctor') || lower.includes('ca') || lower.includes('chartered') || lower.includes('architect') || lower.includes('professional')) {
    return 'Self-Employed Professional';
  }
  if (lower.includes('business') || lower.includes('proprietor') || lower.includes('partner') || lower.includes('director') || lower.includes('self')) {
    return 'Business Owner';
  }
  if (lower.includes('pension') || lower.includes('retired')) return 'Pensioner';
  return null;
}

function normalizePropertyType(raw: string | null): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes('flat') || lower.includes('apartment') || lower.includes('unit')) return 'Flat / Apartment';
  if (lower.includes('house') || lower.includes('villa') || lower.includes('bungalow') || lower.includes('independent')) return 'Independent House';
  if (lower.includes('plot') || lower.includes('land')) return 'Plot of Land';
  if (lower.includes('commercial') || lower.includes('shop') || lower.includes('office')) return 'Commercial Property';
  if (lower.includes('industrial') || lower.includes('factory') || lower.includes('warehouse')) return 'Industrial Property';
  return null;
}

function normalizeOwnershipStatus(raw: string | null): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes('spouse')) return 'Joint with Spouse';
  if (lower.includes('family') || lower.includes('joint')) return 'Joint with Family';
  if (lower.includes('parent') || lower.includes('relative')) return 'Owned by Parent / Relative';
  if (lower.includes('agreement') || lower.includes('under')) return 'Under Agreement';
  if (lower.includes('self') || lower.includes('sole') || lower.includes('individual')) return 'Self-Owned';
  return null;
}

/**
 * Maps extracted values into the EXACT existing CustomerProfile structure without inventing missing values.
 * Only populates fields relevant to the selected loan category.
 */
export function mapExtractionToProfile(
  current: CustomerProfile,
  extraction: DocumentExtractionResponse,
  loanCategory: string
): {
  nextProfile: CustomerProfile;
  statuses: FieldStatusMap;
  mappedCount: number;
  mappingNote: string | null;
} {
  const f = extraction.extracted_fields;
  const { product, note: mappingNote } = mapChecklistCategoryToForecastProduct(loanCategory);
  const isSecured = SECURED_PRODUCTS.has(product);
  const isBusiness = ['Business Loan', 'MSME Loan', 'Working Capital Loan', 'Cash Credit', 'Overdraft', 'Business Loan Top-up'].includes(product);

  const next: CustomerProfile = {
    ...current,
    loan_type: product,
    secured: isSecured,
    property: current.property ? { ...current.property } : null,
  };
  const statuses: FieldStatusMap = {};
  let mappedCount = 0;

  const mark = (fieldKey: string, didExtract: boolean) => {
    statuses[fieldKey] = didExtract ? 'extracted' : 'missing';
    if (didExtract) mappedCount += 1;
  };

  if (f.customer_name && f.customer_name.trim()) {
    next.customer_name = f.customer_name.trim();
    mark('customer_name', true);
  } else {
    mark('customer_name', false);
  }

  const computedAge = ageFromDob(f.date_of_birth);
  if (computedAge !== null) {
    next.age = computedAge;
    mark('age', true);
  } else {
    mark('age', false);
  }

  if (f.mobile && /^[6-9]\d{9}$/.test(f.mobile.replace(/\D/g, '').slice(-10))) {
    next.mobile = f.mobile.replace(/\D/g, '').slice(-10);
    mark('mobile', true);
  } else {
    mark('mobile', false);
  }

  if (f.state && f.state.trim()) {
    next.state = f.state.trim();
    mark('state', true);
  } else {
    mark('state', false);
  }

  if (f.city && f.city.trim()) {
    next.city = f.city.trim();
    mark('city', true);
  } else {
    mark('city', false);
  }

  if (f.pincode && /^\d{6}$/.test(f.pincode.replace(/\D/g, ''))) {
    next.pincode = f.pincode.replace(/\D/g, '');
    mark('pincode', true);
  } else {
    mark('pincode', false);
  }

  const empType = normalizeEmploymentType(f.employment_type);
  if (empType) {
    next.employment_type = empType;
    mark('employment_type', true);
  } else if (isBusiness) {
    // Only mark missing rather than inventing
    mark('employment_type', false);
  }

  const effectiveEmp = next.employment_type;
  const isSalaried = ['Salaried', 'Government Employee', 'Private Employee'].includes(effectiveEmp);

  if (isSalaried) {
    if (typeof f.monthly_gross_salary === 'number' && f.monthly_gross_salary > 0) {
      next.monthly_gross_salary = Math.round(f.monthly_gross_salary);
      mark('monthly_gross_salary', true);
    } else if (typeof f.annual_income === 'number' && f.annual_income > 0 && !f.monthly_net_salary) {
      next.monthly_gross_salary = Math.round(f.annual_income / 12);
      statuses.monthly_gross_salary = 'extracted';
      mappedCount += 1;
    } else {
      mark('monthly_gross_salary', false);
    }

    if (typeof f.monthly_net_salary === 'number' && f.monthly_net_salary > 0) {
      next.monthly_net_salary = Math.round(f.monthly_net_salary);
      mark('monthly_net_salary', true);
    } else {
      mark('monthly_net_salary', false);
    }

    if (f.company_name && f.company_name.trim()) {
      next.company_name = f.company_name.trim();
      mark('company_name', true);
    }
    if (f.salary_account_bank && f.salary_account_bank.trim()) {
      next.salary_account_bank = f.salary_account_bank.trim();
      mark('salary_account_bank', true);
    }
    if (typeof f.total_experience_months === 'number' && f.total_experience_months >= 0) {
      next.total_experience_months = Math.round(f.total_experience_months);
      mark('total_experience_months', true);
    }
  } else {
    if (f.business_name && f.business_name.trim()) {
      next.business_name = f.business_name.trim();
      mark('business_name', true);
    }
    if (f.business_type && f.business_type.trim()) {
      next.business_type = f.business_type.trim();
      mark('business_type', true);
    }
    if (typeof f.business_vintage_months === 'number' && f.business_vintage_months >= 0) {
      next.business_vintage_months = Math.round(f.business_vintage_months);
      mark('business_vintage_months', true);
    }
    if (typeof f.business_turnover === 'number' && f.business_turnover > 0) {
      next.annual_turnover = Math.round(f.business_turnover);
      mark('annual_turnover', true);
    } else {
      mark('annual_turnover', false);
    }
    if (typeof f.net_profit === 'number' && f.net_profit > 0) {
      next.annual_net_profit = Math.round(f.net_profit);
      mark('annual_net_profit', true);
    } else if (typeof f.annual_income === 'number' && f.annual_income > 0) {
      next.annual_net_profit = Math.round(f.annual_income);
      mark('annual_net_profit', true);
    } else {
      mark('annual_net_profit', false);
    }
    if (typeof f.annual_income === 'number' && f.annual_income > 0) {
      next.avg_monthly_income = Math.round(f.annual_income / 12);
      mark('avg_monthly_income', true);
    } else if (typeof f.net_profit === 'number' && f.net_profit > 0) {
      next.avg_monthly_income = Math.round(f.net_profit / 12);
      mark('avg_monthly_income', true);
    }
    if (typeof f.itr_filed === 'boolean') {
      next.itr_filed = f.itr_filed;
      mark('itr_filed', true);
    }
    if (typeof f.gst_registered === 'boolean') {
      next.gst_registered = f.gst_registered;
      mark('gst_registered', true);
    }
    if (typeof f.monthly_banking_turnover === 'number' && f.monthly_banking_turnover > 0) {
      next.monthly_banking_turnover = Math.round(f.monthly_banking_turnover);
      mark('monthly_banking_turnover', true);
    }
  }

  // Also capture business turnover/profit if uploaded for a salaried applicant's side income (only if non-empty)
  if (isBusiness && f.business_name && !next.business_name) {
    next.business_name = f.business_name.trim();
  }

  if (typeof f.cibil_score === 'number' && f.cibil_score >= 300 && f.cibil_score <= 900) {
    next.cibil_score = Math.round(f.cibil_score);
    mark('cibil_score', true);
  } else {
    statuses.cibil_score = 'missing';
  }

  if (typeof f.existing_emi === 'number' && f.existing_emi >= 0) {
    next.existing_emi = Math.round(f.existing_emi);
    mark('existing_emi', true);
  } else {
    mark('existing_emi', false);
  }

  if (typeof f.total_outstanding_loans === 'number' && f.total_outstanding_loans >= 0) {
    next.total_outstanding_loans = Math.round(f.total_outstanding_loans);
    mark('total_outstanding_loans', true);
  }

  // Property fields only relevant for secured loan categories
  if (isSecured) {
    const prop = { ...(next.property || {}) };
    let touchedProp = false;
    if (f.property_location && f.property_location.trim()) {
      prop.location = f.property_location.trim();
      mark('property_location', true);
      touchedProp = true;
    }
    const pType = normalizePropertyType(f.property_type);
    if (pType) {
      prop.property_type = pType;
      mark('property_type', true);
      touchedProp = true;
    }
    if (typeof f.property_market_value === 'number' && f.property_market_value > 0) {
      prop.market_value = Math.round(f.property_market_value);
      mark('property_market_value', true);
      touchedProp = true;
    } else {
      mark('property_market_value', false);
    }
    const pOwn = normalizeOwnershipStatus(f.property_ownership_status);
    if (pOwn) {
      prop.ownership_status = pOwn;
      mark('property_ownership_status', true);
      touchedProp = true;
    }
    if (typeof f.existing_loan_on_property === 'number' && f.existing_loan_on_property >= 0) {
      prop.existing_loan_on_property = Math.round(f.existing_loan_on_property);
      mark('existing_loan_on_property', true);
      touchedProp = true;
    }
    if (f.property_documentation_status && f.property_documentation_status.trim()) {
      const lower = f.property_documentation_status.toLowerCase();
      if (lower.includes('clear') || lower.includes('complete')) prop.documentation_status = 'Complete & Clear Title';
      else if (lower.includes('mutation')) prop.documentation_status = 'Pending Mutation';
      else if (lower.includes('agreement') || lower.includes('gpa')) prop.documentation_status = 'Under Agreement / GPA';
      else prop.documentation_status = 'Legal Verification Required';
      mark('property_documentation_status', true);
      touchedProp = true;
    }
    if (touchedProp) next.property = prop;
  }

  // Flag any conflicting fields
  for (const conflict of extraction.conflicts || []) {
    if (conflict.field) {
      statuses[conflict.field] = 'conflict';
    }
  }

  return { nextProfile: next, statuses, mappedCount, mappingNote };
}

/**
 * Applies a single user-resolved conflict value to the existing CustomerProfile.
 */
export function applyConflictResolution(
  current: CustomerProfile,
  field: string,
  rawValue: string
): CustomerProfile {
  const num = Number(rawValue.replace(/[₹,\s]/g, ''));
  const validNum = !Number.isNaN(num) && Number.isFinite(num);
  const next: CustomerProfile = {
    ...current,
    property: current.property ? { ...current.property } : null,
  };

  switch (field) {
    case 'customer_name':
      next.customer_name = rawValue.trim();
      break;
    case 'age':
    case 'date_of_birth': {
      const computed = ageFromDob(rawValue);
      if (computed !== null) next.age = computed;
      else if (validNum && num >= 18 && num <= 85) next.age = Math.round(num);
      break;
    }
    case 'mobile': {
      const d = rawValue.replace(/\D/g, '').slice(-10);
      if (/^[6-9]\d{9}$/.test(d)) next.mobile = d;
      break;
    }
    case 'state':
      next.state = rawValue.trim();
      break;
    case 'city':
      next.city = rawValue.trim();
      break;
    case 'pincode':
      next.pincode = rawValue.replace(/\D/g, '').slice(0, 6);
      break;
    case 'employment_type': {
      const normalized = normalizeEmploymentType(rawValue);
      if (normalized) next.employment_type = normalized;
      break;
    }
    case 'company_name':
      next.company_name = rawValue.trim();
      break;
    case 'business_name':
      next.business_name = rawValue.trim();
      break;
    case 'monthly_net_salary':
      if (validNum) next.monthly_net_salary = Math.round(num);
      break;
    case 'monthly_gross_salary':
      if (validNum) next.monthly_gross_salary = Math.round(num);
      break;
    case 'annual_income':
      if (validNum) {
        if (['Salaried', 'Government Employee', 'Private Employee'].includes(next.employment_type)) {
          next.monthly_gross_salary = Math.round(num / 12);
        } else {
          next.avg_monthly_income = Math.round(num / 12);
          next.annual_net_profit = Math.round(num);
        }
      }
      break;
    case 'business_turnover':
    case 'annual_turnover':
      if (validNum) next.annual_turnover = Math.round(num);
      break;
    case 'net_profit':
    case 'annual_net_profit':
      if (validNum) next.annual_net_profit = Math.round(num);
      break;
    case 'existing_emi':
      if (validNum) next.existing_emi = Math.round(num);
      break;
    case 'total_outstanding_loans':
      if (validNum) next.total_outstanding_loans = Math.round(num);
      break;
    case 'cibil_score':
      if (validNum && num >= 300 && num <= 900) next.cibil_score = Math.round(num);
      break;
    case 'property_market_value':
      if (validNum) next.property = { ...(next.property || {}), market_value: Math.round(num) };
      break;
    case 'property_location':
      next.property = { ...(next.property || {}), location: rawValue.trim() };
      break;
    default:
      break;
  }

  return next;
}
