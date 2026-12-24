'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { CashfreeCheckout } from '@/components/payments/cashfree-checkout';
import type { PaymentPurpose } from '@/lib/payment-types';

const VALID_PURPOSES = new Set<PaymentPurpose>([
  'subscription',
  'processing_fee',
  'consultation_fee',
  'service_fee',
  'custom_payment',
]);

function PayContent() {
  const params = useSearchParams();
  const rawPurpose = params.get('purpose') as PaymentPurpose | null;
  const planSlug = params.get('plan') || '';
  const billing = params.get('billing') === 'annual' ? 'annual' : 'monthly';
  const initialPurpose: PaymentPurpose =
    rawPurpose && VALID_PURPOSES.has(rawPurpose)
      ? rawPurpose
      : planSlug
        ? 'subscription'
        : 'processing_fee';

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">
          Online Payments
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Vidhata Finance Checkout
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Complete your payment securely via UPI, Debit/Credit Cards, Net Banking, or Wallets using Cashfree Payments.
        </p>
      </div>
      <CashfreeCheckout
        initialPurpose={initialPurpose}
        initialPlanSlug={planSlug}
        initialBillingCycle={billing}
      />
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <PayContent />
    </Suspense>
  );
}
