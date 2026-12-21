'use client';

import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Database, Loader2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function DbSetupNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <Card className="mx-auto max-w-2xl border-amber-200 bg-amber-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-amber-900">
          <Database className="h-5 w-5" /> One-Time Database Setup Required
        </CardTitle>
        <CardDescription className="text-amber-800">
          Run the included SQL migration in your Supabase SQL Editor to activate Main Admin login, Employee accounts, Attendance, and Task Management.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-amber-900">
        <div className="rounded-md border border-amber-300 bg-white px-3 py-2 font-mono text-xs text-slate-800">
          supabase/migrations/20261221000000_employee_management_complete.sql
        </div>
        <p className="text-xs text-amber-800">
          Copy the contents of that file into Supabase Dashboard → SQL Editor → Run. Passwords are stored securely with bcrypt inside Supabase Auth, and no service-role key is required in the app.
        </p>
        {onRetry ? (
          <Button size="sm" variant="outline" onClick={onRetry} className="border-amber-400 bg-white text-amber-900 hover:bg-amber-100">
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
    return (
      <div className="py-24 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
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
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Lock className="h-6 w-6" />
          </div>
          <CardTitle>{adminOnly ? 'Main Admin Sign-In Required' : 'Sign In Required'}</CardTitle>
          <CardDescription>
            {adminOnly
              ? 'This area is restricted to the Vidhata Finance Main Admin (Owner).'
              : 'Sign in with your Employee ID or Main Admin account to access this module.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {adminOnly ? (
            <Button asChild className="bg-primary text-white hover:bg-primary/90">
              <Link href="/admin-login">Go to Main Admin Login</Link>
            </Button>
          ) : (
            <>
              <Button asChild className="bg-primary text-white hover:bg-primary/90">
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
      <Card className="mx-auto my-12 max-w-md border-red-200 bg-red-50">
        <CardHeader className="text-center">
          <ShieldAlert className="mx-auto mb-2 h-8 w-8 text-red-600" />
          <CardTitle className="text-red-900">Access Restricted</CardTitle>
          <CardDescription className="text-red-700">
            This module is available only to the Main Admin. Your account ({user.login_id}) does not have administrator permissions.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild variant="outline" className="bg-white">
            <Link href="/employee/dashboard">Back to My Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
