'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isPublicRoute } from '@/lib/saas-types';
import { PublicShell } from './public-shell';
import { PrivateShell } from './private-shell';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  return isPublicRoute(pathname) ? <PublicShell>{children}</PublicShell> : <PrivateShell>{children}</PrivateShell>;
}
