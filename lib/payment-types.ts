export type PaymentStatus =
  | 'CREATED'
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type PaymentPurpose =
  | 'subscription'
  | 'processing_fee'
  | 'consultation_fee'
  | 'service_fee'
  | 'custom_payment';

export const PAYMENT_PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  subscription: 'SaaS Subscription Plan',
  processing_fee: 'Loan Processing / Advisory Fee',
  consultation_fee: 'Consultation Fee',
  service_fee: 'Documentation & Service Fee',
  custom_payment: 'Other Service Payment',
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; badgeClass: string; description: string }
> = {
  CREATED: {
    label: 'Created',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    description: 'Order initiated and awaiting payment completion.',
  },
  PENDING: {
    label: 'Pending',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300',
    description: 'Payment is being processed and verified with Cashfree.',
  },
  SUCCESS: {
    label: 'Success',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    description: 'Payment verified successfully.',
  },
  FAILED: {
    label: 'Failed',
    badgeClass: 'border-red-300 bg-red-50 text-red-700 dark:border-red-700/60 dark:bg-red-950/40 dark:text-red-300',
    description: 'Payment attempt failed or was declined.',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    description: 'Checkout was cancelled or expired before completion.',
  },
  REFUNDED: {
    label: 'Refunded',
    badgeClass: 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700/60 dark:bg-blue-950/40 dark:text-blue-300',
    description: 'Payment amount has been refunded.',
  },
};

export type PaymentRecord = {
  id: string;
  order_id: string;
  cf_order_id?: string | null;
  cf_payment_id?: string | null;
  receipt_number?: string | null;
  agency_id?: string | null;
  plan_slug?: string | null;
  billing_cycle?: string | null;
  coupon_code?: string | null;
  user_id?: string | null;
  team_member_id?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_mobile?: string | null;
  payment_purpose: string;
  base_amount?: number | null;
  tax_amount?: number | null;
  tax_pct?: number | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  payment_method?: string | null;
  payment_group?: string | null;
  bank_reference?: string | null;
  payment_message?: string | null;
  failure_reason?: string | null;
  environment?: 'sandbox' | 'production' | string;
  payment_timestamp?: string | null;
  webhook_verified?: boolean;
  webhook_verified_at?: string | null;
  server_verified?: boolean;
  server_verified_at?: string | null;
  refund_id?: string | null;
  refund_amount?: number | null;
  refund_status?: string | null;
  refund_arn?: string | null;
  refunded_at?: string | null;
  refund_details?: Record<string, unknown> | null;
  receipt_issued_at?: string | null;
  created_at: string;
  updated_at?: string;
};

export type PaymentSummary = {
  total_transactions: number;
  successful_payments: number;
  failed_payments: number;
  pending_payments: number;
  total_collected: number;
  total_refunds: number;
  today_collections: number;
  monthly_collections: number;
};

// Monotonic state rank so late/duplicate events never downgrade a verified terminal state
const STATUS_RANK: Record<PaymentStatus, number> = {
  CREATED: 1,
  PENDING: 2,
  CANCELLED: 3,
  FAILED: 3,
  SUCCESS: 4,
  REFUNDED: 5,
};

export function canTransitionPaymentStatus(current: PaymentStatus, next: PaymentStatus): boolean {
  if (current === next) return false;
  if (current === 'REFUNDED') return false;
  if (current === 'SUCCESS') return next === 'REFUNDED';
  // Allow retrying/completing a failed or cancelled order if Cashfree later captures a valid payment
  if ((current === 'FAILED' || current === 'CANCELLED') && (next === 'SUCCESS' || next === 'REFUNDED')) {
    return true;
  }
  return STATUS_RANK[next] > STATUS_RANK[current];
}

export function formatINR(amount: number | null | undefined, currency = 'INR'): string {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `INR ${num.toFixed(2)}`;
  }
}

export function formatPaymentDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function purposeLabel(purpose?: string | null): string {
  if (!purpose) return 'Service Payment';
  return PAYMENT_PURPOSE_LABELS[purpose as PaymentPurpose] || purpose.replace(/_/g, ' ');
}

export function csvSafeCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
