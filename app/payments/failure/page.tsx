'use client';

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { PaymentStatusView } from '@/components/payments/payment-status-view';

export default function PaymentFailurePage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <div className="px-4 sm:px-6">
        <PaymentStatusView mode="failure" />
      </div>
    </Suspense>
  );
}
