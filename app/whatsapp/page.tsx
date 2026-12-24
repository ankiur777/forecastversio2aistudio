'use client';

import { RequireAuth } from '@/components/auth-guard';
import { WhatsAppAdminView } from '@/components/whatsapp/whatsapp-admin-page';

export default function WhatsAppPage() {
  return (
    <RequireAuth adminOnly>
      <WhatsAppAdminView />
    </RequireAuth>
  );
}
