'use client';

import { CreditCard } from 'lucide-react';
import { RequireAuth } from '@/components/auth-guard';
import { AdminPaymentsDashboard } from '@/components/payments/admin-payments-dashboard';

export default function AdminPaymentsPage() {
  return (
    <RequireAuth adminOnly>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">
            <CreditCard className="h-4 w-4" /> Administration
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Payment Management</h1>
          <p className="text-sm text-muted-foreground">
            Track Cashfree collections, filter transactions, manage refunds, inspect webhook logs, and export reports.
          </p>
        </div>
        <AdminPaymentsDashboard />
      </div>
    </RequireAuth>
  );
}
