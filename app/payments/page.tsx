'use client';

import Link from 'next/link';
import { CreditCard, Shield } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { RequireAuth } from '@/components/auth-guard';
import { CashfreeCheckout } from '@/components/payments/cashfree-checkout';
import { PaymentHistoryTable } from '@/components/payments/payment-history-table';
import { useAuth } from '@/lib/auth-context';

function PaymentsContent() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Super Admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">
            <CreditCard className="h-4 w-4" /> Cashfree Payments
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Payments &amp; Receipts</h1>
          <p className="text-sm text-muted-foreground">
            Make secure payments online, verify pending transactions, and download verified PDF receipts.
          </p>
        </div>
        {isAdmin ? (
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/payments">
              <Shield className="mr-1.5 h-3.5 w-3.5" /> Admin Payment Dashboard
            </Link>
          </Button>
        ) : null}
      </div>

      <Tabs defaultValue="history" className="space-y-4">
        <TabsList>
          <TabsTrigger value="history">Payment History</TabsTrigger>
          <TabsTrigger value="checkout">Make a Payment</TabsTrigger>
        </TabsList>
        <TabsContent value="history">
          <PaymentHistoryTable />
        </TabsContent>
        <TabsContent value="checkout">
          <CashfreeCheckout />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <RequireAuth>
      <PaymentsContent />
    </RequireAuth>
  );
}
