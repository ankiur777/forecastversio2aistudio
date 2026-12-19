import { getSupabase } from './supabase';
import type { LinkCheckResult } from './url-safety';

export type FreshnessStatus =
  | 'Verified Today'
  | 'Recently Verified'
  | 'Verification Required'
  | 'Outdated'
  | 'Source Unavailable';

export type SourcePriorityTier =
  | 'Official Product Page'
  | 'Official Interest Rate Page'
  | 'Official PDF Rate Card'
  | 'Official Circular / Announcement'
  | 'RBI Publication';

export type ProductVerificationMeta = {
  product_id: string;
  apply_url?: string | null;
  product_description_url?: string | null;
  interest_rate_url?: string | null;
  eligibility_url?: string | null;
  processing_fee_url?: string | null;
  source_document_url?: string | null;
  source_priority?: SourcePriorityTier | null;
  salaried_rate_min?: number | null;
  salaried_rate_max?: number | null;
  self_employed_rate_min?: number | null;
  self_employed_rate_max?: number | null;
  rate_type?: 'Fixed' | 'Floating' | 'Fixed / Floating' | 'Not Available' | null;
  loan_amount_slabs?: string | null;
  cibil_conditions?: string | null;
  additional_charges?: string | null;
  processing_fee_text?: string | null;
  eligibility_summary?: string | null;
  effective_date?: string | null;
  rate_validity_period?: string | null;
  link_checks?: Partial<
    Record<
      'website' | 'apply_url' | 'product_description_url' | 'interest_rate_url' | 'eligibility_url' | 'processing_fee_url',
      LinkCheckResult
    >
  >;
  source_unavailable?: boolean;
  last_checked_at?: string | null;
  last_verified_at?: string | null;
};

export type VerificationMetaMap = Record<string, ProductVerificationMeta>;

export type PendingFieldChange = {
  field: string;
  label: string;
  old_value: string | null;
  new_value: string | null;
  target: 'product' | 'lender' | 'meta';
};

export type PendingBankUpdate = {
  id: string;
  product_id: string;
  lender_id: string;
  lender_name: string;
  product_name: string;
  source_url: string;
  source_priority: SourcePriorityTier;
  effective_date: string | null;
  notes: string | null;
  changes: PendingFieldChange[];
  status: 'pending' | 'approved' | 'rejected';
  discovered_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
};

export type VerificationHistoryEntry = {
  id: string;
  product_id: string;
  lender_name: string;
  product_name: string;
  action: 'approved' | 'rejected' | 'link_repaired' | 'scanned' | 'manual_edit';
  summary: string;
  source_url: string | null;
  changes: PendingFieldChange[];
  performed_by: string;
  created_at: string;
};

export type VerificationScheduleConfig = {
  enabled: boolean;
  interest_rates_interval: 'daily' | 'weekly' | 'manual';
  product_info_interval: 'daily' | 'weekly' | 'monthly' | 'manual';
  apply_links_interval: 'daily' | 'weekly' | 'monthly' | 'manual';
  eligibility_interval: 'daily' | 'weekly' | 'monthly' | 'manual';
  last_rates_check_at: string | null;
  last_products_check_at: string | null;
  last_links_check_at: string | null;
  last_eligibility_check_at: string | null;
};

export const DEFAULT_VERIFICATION_SCHEDULE: VerificationScheduleConfig = {
  enabled: true,
  interest_rates_interval: 'daily',
  product_info_interval: 'weekly',
  apply_links_interval: 'weekly',
  eligibility_interval: 'weekly',
  last_rates_check_at: null,
  last_products_check_at: null,
  last_links_check_at: null,
  last_eligibility_check_at: null,
};

export const SETTINGS_KEYS = {
  meta: 'bank_verification_metadata',
  pending: 'bank_pending_updates',
  history: 'bank_verification_history',
  schedule: 'bank_verification_schedule',
} as const;

/**
 * Validates that a link is safe to render in an <a href> tag in the browser.
 */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function computeFreshnessStatus(
  lastVerifiedAt: string | null | undefined,
  options?: { sourceUnavailable?: boolean; linkBroken?: boolean }
): FreshnessStatus {
  if (options?.sourceUnavailable || options?.linkBroken) return 'Source Unavailable';
  if (!lastVerifiedAt) return 'Verification Required';
  const parsed = new Date(lastVerifiedAt);
  if (Number.isNaN(parsed.getTime())) return 'Verification Required';

  const now = new Date();
  const sameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();
  if (sameDay) return 'Verified Today';

  const diffDays = (now.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays <= 7) return 'Recently Verified';
  if (diffDays <= 30) return 'Verification Required';
  return 'Outdated';
}

export function isIntervalDue(lastRunIso: string | null, interval: 'daily' | 'weekly' | 'monthly' | 'manual'): boolean {
  if (interval === 'manual') return false;
  if (!lastRunIso) return true;
  const last = new Date(lastRunIso).getTime();
  if (Number.isNaN(last)) return true;
  const ageHours = (Date.now() - last) / (1000 * 60 * 60);
  if (interval === 'daily') return ageHours >= 24;
  if (interval === 'weekly') return ageHours >= 24 * 7;
  return ageHours >= 24 * 30;
}

export function formatRateDisplay(
  min: number | null | undefined,
  max: number | null | undefined
): string {
  if (min == null && max == null) return 'Not Available';
  if (min != null && max != null) {
    return min === max ? `${min}% p.a.` : `${min}%–${max}% p.a.`;
  }
  if (min != null) return `From ${min}% p.a.`;
  return `Up to ${max}% p.a.`;
}

/**
 * Sanity bounds per loan category so a Home Loan rate never overwrites a Personal Loan or vice versa.
 */
export function isReasonableRateForCategory(productName: string, rate: number): boolean {
  if (!Number.isFinite(rate) || rate <= 0 || rate > 45) return false;
  const lower = productName.toLowerCase();
  if (lower.includes('home loan') && !lower.includes('top-up')) {
    return rate >= 6.0 && rate <= 15.0;
  }
  if (lower.includes('personal loan')) {
    return rate >= 8.5 && rate <= 38.0;
  }
  if (lower.includes('loan against property') || lower.includes('mortgage')) {
    return rate >= 7.5 && rate <= 22.0;
  }
  if (lower.includes('business loan') || lower.includes('msme')) {
    return rate >= 8.5 && rate <= 36.0;
  }
  if (lower.includes('gold loan')) {
    return rate >= 6.5 && rate <= 28.0;
  }
  if (lower.includes('car loan') || lower.includes('vehicle')) {
    return rate >= 7.0 && rate <= 24.0;
  }
  return rate >= 5.5 && rate <= 40.0;
}

export async function loadSetting<T>(key: string, fallback: T): Promise<T> {
  const supabase = getSupabase();
  if (!supabase) return fallback;
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error || !data?.value) return fallback;
    return data.value as T;
  } catch {
    return fallback;
  }
}

export async function saveSetting<T>(key: string, value: T): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Database not configured');
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
}

export async function loadVerificationMeta(): Promise<VerificationMetaMap> {
  return loadSetting<VerificationMetaMap>(SETTINGS_KEYS.meta, {});
}

export async function loadPendingUpdates(): Promise<PendingBankUpdate[]> {
  return loadSetting<PendingBankUpdate[]>(SETTINGS_KEYS.pending, []);
}

export async function loadVerificationHistory(): Promise<VerificationHistoryEntry[]> {
  return loadSetting<VerificationHistoryEntry[]>(SETTINGS_KEYS.history, []);
}

export async function loadVerificationSchedule(): Promise<VerificationScheduleConfig> {
  const loaded = await loadSetting<Partial<VerificationScheduleConfig>>(
    SETTINGS_KEYS.schedule,
    DEFAULT_VERIFICATION_SCHEDULE
  );
  return { ...DEFAULT_VERIFICATION_SCHEDULE, ...loaded };
}

/**
 * Curated official product-page hints for major Indian lenders, prioritizing RBI-mandated .bank.in
 * and official lender portals. Every URL is ALWAYS verified live via safeVerifyBankLink before saving.
 */
export const OFFICIAL_URL_CANDIDATES: Record<string, { website?: string[]; products: Record<string, string[]> }> = {
  sbi: {
    website: ['https://sbi.bank.in', 'https://sbi.co.in'],
    products: {
      'Home Loan': [
        'https://homeloans.sbi.bank.in/',
        'https://sbi.bank.in/web/personal-banking/loans/home-loans',
        'https://sbi.co.in/web/personal-banking/loans/home-loans',
      ],
      'Home Loan Top-up': ['https://sbi.bank.in/web/personal-banking/loans/home-loans'],
      'Personal Loan': [
        'https://sbi.bank.in/web/personal-banking/loans/personal-loans',
        'https://sbi.bank.in/web/personal-banking/loans/personal-loans/xpress-credit-personal-loan',
        'https://sbi.co.in/web/personal-banking/loans/personal-loans',
      ],
      'Gold Loan': ['https://sbi.bank.in/web/personal-banking/loans/gold-loan'],
      'Loan Balance Transfer': ['https://sbi.bank.in/web/personal-banking/loans/personal-loans'],
      'Loan Against Property': ['https://sbi.bank.in/web/personal-banking/loans/loan-against-property'],
    },
  },
  hdfc: {
    website: ['https://www.hdfc.bank.in', 'https://www.hdfcbank.com'],
    products: {
      'Personal Loan': ['https://www.hdfc.bank.in/personal-loan', 'https://www.hdfcbank.com/personal/borrow/popular-loans/personal-loan'],
      'Home Loan': ['https://homeloans.hdfc.bank.in/', 'https://www.hdfc.bank.in/home-loans'],
      'Home Loan Top-up': ['https://homeloans.hdfc.bank.in/', 'https://www.hdfc.bank.in/home-loans'],
      'New Car Loan': ['https://www.hdfc.bank.in/car-loan', 'https://www.hdfcbank.com/personal/borrow/popular-loans/car-loan'],
      'Used Car Loan': ['https://www.hdfc.bank.in/used-car-loan', 'https://www.hdfc.bank.in/car-loan'],
      'Loan Against Property': ['https://www.hdfc.bank.in/loan-against-property'],
      'Business Loan': ['https://www.hdfc.bank.in/business-loan'],
      'Loan Balance Transfer': ['https://www.hdfc.bank.in/personal-loan'],
    },
  },
  icici: {
    website: ['https://www.icici.bank.in', 'https://www.icicibank.com'],
    products: {
      'Personal Loan': ['https://www.icici.bank.in/personal-banking/loans/personal-loan'],
      'Home Loan': ['https://www.icici.bank.in/personal-banking/loans/home-loan'],
      'Home Loan Top-up': ['https://www.icici.bank.in/personal-banking/loans/home-loan/home-loan-top-up'],
      'Loan Against Property': ['https://www.icici.bank.in/personal-banking/loans/loan-against-property'],
      'New Car Loan': ['https://www.icici.bank.in/personal-banking/loans/car-loan'],
      'Business Loan': ['https://www.icici.bank.in/business-banking/loans/business-loan'],
    },
  },
  axis: {
    website: ['https://www.axis.bank.in', 'https://www.axisbank.com'],
    products: {
      'Personal Loan': ['https://www.axis.bank.in/loans/personal-loan'],
      'Home Loan': ['https://www.axis.bank.in/loans/home-loan'],
      'Loan Against Property': ['https://www.axis.bank.in/loans/loan-against-property'],
      'New Car Loan': ['https://www.axis.bank.in/loans/car-loan'],
      'Business Loan': ['https://www.axis.bank.in/loans/business-loan'],
      'Loan Balance Transfer': ['https://www.axis.bank.in/loans/personal-loan'],
    },
  },
  baroda: {
    website: ['https://bankofbaroda.bank.in', 'https://www.bankofbaroda.in'],
    products: {
      'Personal Loan': ['https://bankofbaroda.bank.in/loans/personal-loan'],
      'Home Loan': ['https://bankofbaroda.bank.in/loans/home-loan'],
      'Loan Against Property': ['https://bankofbaroda.bank.in/loans/loan-against-property'],
      'Business Loan': ['https://bankofbaroda.bank.in/business-banking/msme-banking/loans-and-advances'],
    },
  },
  pnb: {
    website: ['https://pnb.bank.in', 'https://www.pnbindia.in'],
    products: {
      'Personal Loan': ['https://pnb.bank.in/personal-loans.html', 'https://www.pnbindia.in/personal-Loans.html'],
      'Home Loan': ['https://pnb.bank.in/housing-finance.html', 'https://www.pnbindia.in/Housing-Finance.html'],
      'Gold Loan': ['https://pnb.bank.in/gold-loan.html', 'https://www.pnbindia.in/Gold-Loan.html'],
      'Cash Credit': ['https://pnb.bank.in/msme-loans.html', 'https://www.pnbindia.in/MSME-Loans.html'],
      'Overdraft': ['https://pnb.bank.in/msme-loans.html', 'https://www.pnbindia.in/MSME-Loans.html'],
    },
  },
  canara: {
    website: ['https://canarabank.bank.in', 'https://canarabank.com'],
    products: {
      'Personal Loan': ['https://canarabank.com/pages/personal-loan'],
      'Home Loan': ['https://canarabank.com/pages/home-loan'],
      'Gold Loan': ['https://canarabank.com/pages/gold-loan'],
    },
  },
  union: {
    website: ['https://www.unionbankofindia.bank.in', 'https://www.unionbankofindia.co.in'],
    products: {
      'Personal Loan': ['https://www.unionbankofindia.co.in/english/personal-loan.aspx'],
      'Home Loan': ['https://www.unionbankofindia.co.in/english/home-loan.aspx'],
      'Gold Loan': ['https://www.unionbankofindia.co.in/english/gold-loan.aspx'],
    },
  },
  kotak: {
    website: ['https://www.kotak.bank.in', 'https://www.kotak.com'],
    products: {
      'Personal Loan': ['https://www.kotak.com/en/personal-banking/loans/personal-loan.html'],
      'Home Loan': ['https://www.kotak.com/en/personal-banking/loans/home-loan.html'],
      'Business Loan': ['https://www.kotak.com/en/business/loans/business-loan.html'],
      'Loan Against Property': ['https://www.kotak.com/en/personal-banking/loans/loan-against-property.html'],
    },
  },
  idfc: {
    website: ['https://www.idfcfirst.bank.in', 'https://www.idfcfirstbank.com'],
    products: {
      'Personal Loan': ['https://www.idfcfirst.bank.in/personal-banking/loans/personal-loan', 'https://www.idfcfirstbank.com/personal-banking/loans/personal-loan'],
      'Home Loan': ['https://www.idfcfirst.bank.in/personal-banking/loans/home-loan', 'https://www.idfcfirstbank.com/personal-banking/loans/home-loan'],
      'Business Loan': ['https://www.idfcfirst.bank.in/business-banking/loans/business-loan', 'https://www.idfcfirstbank.com/business-banking/loans/business-loan'],
    },
  },
  federal: {
    website: ['https://www.federal.bank.in', 'https://www.federalbank.co.in'],
    products: {
      'Personal Loan': ['https://www.federalbank.co.in/personal-loan'],
      'Home Loan': ['https://www.federalbank.co.in/home-loan'],
      'Gold Loan': ['https://www.federalbank.co.in/gold-loan'],
    },
  },
  indusind: {
    website: ['https://www.indusind.bank.in', 'https://www.indusind.com'],
    products: {
      'Personal Loan': ['https://www.indusind.com/in/en/personal/loans/personal-loan.html'],
      'Home Loan': ['https://www.indusind.com/in/en/personal/loans/home-loan.html'],
      'Loan Against Property': ['https://www.indusind.com/in/en/personal/loans/loan-against-property.html'],
    },
  },
  lichfl: {
    website: ['https://www.lichousing.com'],
    products: {
      'Home Loan': ['https://www.lichousing.com/home-loan'],
      'Loan Against Property': ['https://www.lichousing.com/loan-against-property'],
    },
  },
};

export function findUrlCandidatesForLender(lenderName: string, productName: string): string[] {
  const n = lenderName.toLowerCase();
  let key: string | null = null;
  if (n.includes('sbi') || n.includes('state bank of india')) key = 'sbi';
  else if (n.includes('hdfc')) key = 'hdfc';
  else if (n.includes('icici') && !n.includes('hfc')) key = 'icici';
  else if (n.includes('axis')) key = 'axis';
  else if (n.includes('baroda')) key = 'baroda';
  else if (n.includes('pnb') && !n.includes('housing')) key = 'pnb';
  else if (n.includes('canara')) key = 'canara';
  else if (n.includes('union bank') && !n.includes('city')) key = 'union';
  else if (n.includes('kotak')) key = 'kotak';
  else if (n.includes('idfc')) key = 'idfc';
  else if (n.includes('federal')) key = 'federal';
  else if (n.includes('indusind')) key = 'indusind';
  else if (n.includes('lic housing')) key = 'lichfl';
  if (!key) return [];
  return OFFICIAL_URL_CANDIDATES[key]?.products[productName] || [];
}
