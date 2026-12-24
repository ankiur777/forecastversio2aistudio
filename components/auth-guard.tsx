'use client';

import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Database, Loader2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BrandLogo } from './brand-logo';

export function BrandLoadingScreen({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 py-16">
      <BrandLogo size="md" rounded className="shadow-sm" />
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2DBF91]" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function DbSetupNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <Card className="mx-auto max-w-2xl border-[#D99A32]/35 bg-[#D99A32]/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <Database className="h-5 w-5 text-[#D99A32]" /> One-Time Database Setup Required
        </CardTitle>
        <CardDescription>
          Run the included SQL migration in your Supabase SQL Editor to activate Main Admin login, Employee accounts, Attendance, and Task Management.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-foreground">
        <div className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs">
          supabase/migrations/20261221000000_employee_management_complete.sql
        </div>
        <p className="text-xs text-muted-foreground">
          Copy the contents of that file into Supabase Dashboard → SQL Editor → Run. Passwords are stored securely with bcrypt inside Supabase Auth, and no service-role key is required in the app.
        </p>
        {onRetry ? (
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RefreshCw className="mr-2 h-4 w-4" /> Re-check Database Status
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function RequireAuth({
  children,
  adminOnly = false,
  allowPasswordChangePending = false,
}: {
  children: ReactNode;
  adminOnly?: boolean;
  allowPasswordChangePending?: boolean;
}) {
  const { user, loading, dbSetupRequired, refresh } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || dbSetupRequired) return;
    if (user && user.must_change_password && !allowPasswordChangePending) {
      router.replace('/change-password');
    }
  }, [user, loading, dbSetupRequired, allowPasswordChangePending, router]);

  if (loading) {
    return <BrandLoadingScreen />;
  }

  if (dbSetupRequired) {
    return (
      <div className="py-10">
        <DbSetupNotice onRetry={refresh} />
      </div>
    );
  }

  if (!user) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E5F7F0] text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#2DBF91]">
            <Lock className="h-5 w-5" />
          </div>
          <CardTitle>{adminOnly ? 'Main Admin Sign-In Required' : 'Sign In Required'}</CardTitle>
          <CardDescription>
            {adminOnly
              ? 'This area is restricted to the VITTVEDA Main Admin (Owner).'
              : 'Sign in with your Employee ID or Main Admin account to access this module.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {adminOnly ? (
            <Button asChild>
              <Link href="/admin-login">Go to Main Admin Login</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href="/login">Employee Login</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/admin-login">Main Admin Login</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  if (adminOnly && user.role !== 'Super Admin') {
    return (
      <Card className="mx-auto my-12 max-w-md border-[#D95353]/30 bg-[#D95353]/5">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-[#D95353]/12 text-[#D95353]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <CardTitle>Access Restricted</CardTitle>
          <CardDescription>
            This module is available only to the Main Admin. Your account ({user.login_id}) does not have administrator permissions.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild variant="outline">
            <Link href="/employee/dashboard">Back to My Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
