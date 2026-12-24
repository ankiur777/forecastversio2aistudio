'use client';

import { useSearchParams } from 'next/navigation';
import { RequireAuth } from '@/components/auth-guard';
import { AiAssistantHub } from '@/components/ai/ai-assistant-hub';

function AiAssistantInner() {
  const params = useSearchParams();
  const tab = params.get('tab') || 'search';
  const validTabs = new Set(['search', 'leads', 'copilot', 'documents', 'reports']);
  return <AiAssistantHub defaultTab={validTabs.has(tab) ? tab : 'search'} />;
}

export default function AiAssistantPage() {
  return (
    <RequireAuth>
      <AiAssistantInner />
    </RequireAuth>
  );
}
