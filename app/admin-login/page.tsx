'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth-context';
import { DbSetupNotice } from '@/components/auth-guard';

export default function AdminLoginPage() {
  const router = useRouter();
  const { user, loading, dbSetupRequired, adminInitialized, setSession, refresh } = useAuth();

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // First-run Main Admin setup state
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupMobile, setSetupMobile] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  if (user && user.role === 'Super Admin') {
    return (
      <Card className="mx-auto my-12 max-w-md text-center">
        <CardHeader>
          <CardTitle>Already Signed In as Main Admin</CardTitle>
          <CardDescription>{user.name} ({user.login_id})</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Button asChild className="bg-primary text-white hover:bg-primary/90">
            <Link href="/management">Open Management Dashboard <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/employees">Open Employee Management</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'vidhata-app',
        },
        credentials: 'include',
        body: JSON.stringify({ identifier, password, portal: 'admin' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Sign-in failed.');
        return;
      }
      setSession(data.user, data.token);
      router.push(data.redirect_to || '/management');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (setupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'vidhata-app',
        },
        credentials: 'include',
        body: JSON.stringify({
          name: setupName,
          email: setupEmail,
          mobile: setupMobile,
          password: setupPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Main Admin setup failed.');
        return;
      }
      if (data.user && data.token) {
        setSession(data.user, data.token);
        router.push('/management');
      } else {
        await refresh();
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!adminInitialized) {
    return (
      <div className="mx-auto max-w-md py-8">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <CardTitle>First-Run Main Admin Setup</CardTitle>
            <CardDescription>
              Create the single owner account (Login ID: <span className="font-mono font-semibold">VF-ADMIN-000</span>). This setup locks permanently once completed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <Label htmlFor="setup-name">Owner Full Name</Label>
                <Input id="setup-name" required value={setupName} onChange={e => setSetupName(e.target.value)} placeholder="e.g. Rajesh Sharma" />
              </div>
              <div>
                <Label htmlFor="setup-email">Admin Email</Label>
                <Input id="setup-email" type="email" required value={setupEmail} onChange={e => setSetupEmail(e.target.value)} placeholder="owner@vidhatafinance.com" />
              </div>
              <div>
                <Label htmlFor="setup-mobile">Mobile Number (optional)</Label>
                <Input id="setup-mobile" value={setupMobile} onChange={e => setSetupMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" />
              </div>
              <div>
                <Label htmlFor="setup-pw">Password (min 8 characters)</Label>
                <Input id="setup-pw" type="password" required minLength={8} value={setupPassword} onChange={e => setSetupPassword(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="setup-confirm">Confirm Password</Label>
                <Input id="setup-confirm" type="password" required minLength={8} value={setupConfirm} onChange={e => setSetupConfirm(e.target.value)} />
              </div>
              {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
              <Button type="submit" disabled={submitting} className="w-full bg-primary text-white hover:bg-primary/90">
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create Main Admin Account
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle>Main Admin Login</CardTitle>
          <CardDescription>
            Business Owner portal with full access to employees, teams, commissions, CRM, and settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="admin-id">Admin Login ID or Email</Label>
              <Input
                id="admin-id"
                required
                autoComplete="username"
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder="VF-ADMIN-000 or owner email"
              />
            </div>
            <div>
              <Label htmlFor="admin-pw">Password</Label>
              <Input
                id="admin-pw"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
            <Button type="submit" disabled={submitting} className="w-full bg-primary text-white hover:bg-primary/90">
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Sign In as Main Admin
            </Button>
          </form>

          <div className="space-y-1.5 border-t pt-4 text-center text-xs text-muted-foreground">
            <div>Are you an employee? <Link href="/login" className="font-medium text-primary hover:underline">Use Employee Login</Link></div>
            <div>New DSA agency? <Link href="/register" className="font-medium text-[#2563EB] hover:underline">Start Free Trial</Link></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
