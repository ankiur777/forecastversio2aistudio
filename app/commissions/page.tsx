'use client';

import { RequireAuth } from '@/components/auth-guard';
import { CommissionsHub } from '@/components/commissions/commissions-hub';

export default function CommissionsPage() {
  return (
    <RequireAuth>
      <CommissionsHub />
    </RequireAuth>
  );
}
