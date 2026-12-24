'use client';

import { RequireAuth } from '@/components/auth-guard';
import { LeadIntegrationsView } from '@/components/lead-capture/lead-integrations-view';

export default function LeadIntegrationsPage() {
  return (
    <RequireAuth adminOnly>
      <LeadIntegrationsView />
    </RequireAuth>
  );
}
