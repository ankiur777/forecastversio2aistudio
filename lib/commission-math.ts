export type CommissionStatus =
  | 'Not Eligible'
  | 'Expected'
  | 'Disbursement Confirmed'
  | 'Submitted for Commission'
  | 'Under Process'
  | 'Approved'
  | 'Received'
  | 'Partially Received'
  | 'Disputed'
  | 'Paid to Employee'
  | 'Paid'
  | 'Cancelled';

export const COMMISSION_PIPELINE_STATUSES: CommissionStatus[] = [
  'Not Eligible',
  'Expected',
  'Disbursement Confirmed',
  'Submitted for Commission',
  'Under Process',
  'Approved',
  'Received',
  'Partially Received',
  'Disputed',
  'Paid to Employee',
];

export const AGREEMENT_LOAN_CATEGORIES = [
  'Home Loan',
  'Personal Loan',
  'Business Loan',
  'Loan Against Property',
  'Mortgage Loan',
  'MSME Loan',
  'Working Capital Loan',
  'Loan Balance Transfer',
] as const;

export type CommissionSlab = {
  min_amount: number;
  max_amount: number | null;
  rate_pct: number;
  fixed_amount?: number;
};

export type CommissionAgreement = {
  id: string;
  lender_id: string | null;
  partner_name: string;
  loan_category: string;
  commission_type: 'percentage' | 'fixed' | 'slab';
  commission_rate: number;
  fixed_amount: number;
  slabs: CommissionSlab[];
  min_disbursement: number;
  effective_from: string | null;
  valid_until: string | null;
  tds_pct: number;
  other_deduction_pct: number;
  payout_conditions: string | null;
  remarks: string | null;
  is_active: boolean;
};

export type EmployeeCommissionRule = {
  id: string;
  rule_scope: 'employee' | 'role' | 'sub_dsa';
  team_member_id: string | null;
  sub_dsa_id: string | null;
  role_name: string | null;
  loan_category: string;
  share_pct: number;
  incentive_flat: number;
  is_active: boolean;
  notes: string | null;
};

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function calculateExpectedCommission(
  disbursedAmount: number,
  agreement: CommissionAgreement | null | undefined,
  fallbackRatePct = 0
): {
  gross: number;
  effectiveRatePct: number;
  tdsAmount: number;
  otherDeductions: number;
  netCommission: number;
} {
  const amt = Math.max(0, Number(disbursedAmount) || 0);
  if (amt <= 0) {
    return { gross: 0, effectiveRatePct: 0, tdsAmount: 0, otherDeductions: 0, netCommission: 0 };
  }

  if (!agreement) {
    const rate = Math.max(0, Math.min(100, Number(fallbackRatePct) || 0));
    const gross = round2((amt * rate) / 100);
    return { gross, effectiveRatePct: rate, tdsAmount: 0, otherDeductions: 0, netCommission: gross };
  }

  if (amt < Number(agreement.min_disbursement || 0)) {
    return { gross: 0, effectiveRatePct: 0, tdsAmount: 0, otherDeductions: 0, netCommission: 0 };
  }

  let gross = 0;
  let effectiveRatePct = Number(agreement.commission_rate || 0);

  if (agreement.commission_type === 'fixed') {
    gross = round2(Number(agreement.fixed_amount || 0));
    effectiveRatePct = amt > 0 ? round2((gross / amt) * 100) : 0;
  } else if (agreement.commission_type === 'slab' && Array.isArray(agreement.slabs) && agreement.slabs.length > 0) {
    const matched = agreement.slabs.find(
      (s) =>
        amt >= Number(s.min_amount || 0) &&
        (s.max_amount === null || s.max_amount === undefined || amt <= Number(s.max_amount))
    );
    if (matched) {
      if (matched.fixed_amount && Number(matched.fixed_amount) > 0) {
        gross = round2(Number(matched.fixed_amount));
        effectiveRatePct = amt > 0 ? round2((gross / amt) * 100) : 0;
      } else {
        effectiveRatePct = Math.max(0, Math.min(100, Number(matched.rate_pct || 0)));
        gross = round2((amt * effectiveRatePct) / 100);
      }
    }
  } else {
    effectiveRatePct = Math.max(0, Math.min(100, Number(agreement.commission_rate || 0)));
    gross = round2((amt * effectiveRatePct) / 100);
  }

  const tdsAmount = round2((gross * Math.max(0, Math.min(50, Number(agreement.tds_pct || 0)))) / 100);
  const otherDeductions = round2(
    (gross * Math.max(0, Math.min(50, Number(agreement.other_deduction_pct || 0)))) / 100
  );
  const netCommission = Math.max(0, round2(gross - tdsAmount - otherDeductions));

  return { gross, effectiveRatePct, tdsAmount, otherDeductions, netCommission };
}

export function matchCommissionAgreement(
  agreements: CommissionAgreement[],
  partnerName: string,
  loanCategory: string,
  disbursementDate?: string | null
): CommissionAgreement | null {
  const pNorm = partnerName.trim().toLowerCase();
  const cNorm = loanCategory.trim().toLowerCase();
  const refDate = disbursementDate || new Date().toISOString().slice(0, 10);

  const active = agreements.filter((a) => {
    if (!a.is_active) return false;
    if (a.effective_from && refDate < a.effective_from) return false;
    if (a.valid_until && refDate > a.valid_until) return false;
    return true;
  });

  // Exact partner + category match first, then partner + All
  return (
    active.find(
      (a) => a.partner_name.trim().toLowerCase() === pNorm && a.loan_category.trim().toLowerCase() === cNorm
    ) ||
    active.find(
      (a) => a.partner_name.trim().toLowerCase() === pNorm && a.loan_category.trim().toLowerCase() === 'all'
    ) ||
    null
  );
}

export function calculateEmployeePayoutFromRules(
  netCommission: number,
  rules: EmployeeCommissionRule[],
  ctx: { teamMemberId?: string | null; role?: string | null; loanCategory: string }
): { payable: number; incentive: number; matchedRule: EmployeeCommissionRule | null } {
  const active = rules.filter((r) => r.is_active);
  const catLower = ctx.loanCategory.toLowerCase();

  const matchCat = (r: EmployeeCommissionRule) =>
    r.loan_category.toLowerCase() === 'all' || r.loan_category.toLowerCase() === catLower;

  const matched =
    (ctx.teamMemberId &&
      active.find((r) => r.rule_scope === 'employee' && r.team_member_id === ctx.teamMemberId && matchCat(r))) ||
    (ctx.role &&
      active.find((r) => r.rule_scope === 'role' && (r.role_name || '').toLowerCase() === ctx.role!.toLowerCase() && matchCat(r))) ||
    null;

  if (!matched) {
    return { payable: 0, incentive: 0, matchedRule: null };
  }
  const share = round2((Math.max(0, netCommission) * Math.max(0, Math.min(100, Number(matched.share_pct || 0)))) / 100);
  const incentive = round2(Math.max(0, Number(matched.incentive_flat || 0)));
  return { payable: round2(share + incentive), incentive, matchedRule: matched };
}

export function safeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function parseCsvText(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    const next = csv[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur.trim());
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cur.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  row.push(cur.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}
