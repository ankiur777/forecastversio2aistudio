'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BarChart3, Eye, EyeOff, Loader2, ShieldCheck, Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth-context';
import { BrandLoadingScreen, DbSetupNotice } from '@/components/auth-guard';
import { BrandLogo } from '@/components/brand-logo';

export default function AdminLoginPage() {
  const router = useRouter();
  const { user, loading, dbSetupRequired, adminInitialized, setSession, refresh } = useAuth();

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Main Admin setup state
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupMobile, setSetupMobile] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return <BrandLoadingScreen />;

  if (dbSetupRequired) {
    return (
      <div className="px-4 py-10">
        <DbSetupNotice onRetry={refresh} />
      </div>
    );
  }

  if (user && user.role === 'Super Admin') {
    return (
      <div className="px-4 py-16">
        <Card className="mx-auto max-w-md text-center">
          <CardHeader className="items-center">
            <BrandLogo size="sm" rounded className="mb-3" />
            <CardTitle>Already Signed In as Main Admin</CardTitle>
            <CardDescription>{user.name} ({user.login_id})</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button asChild className="w-full">
              <Link href="/management">Open Management Dashboard <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/employees">Open Employee Management</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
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
      <div className="mx-auto max-w-md px-4 py-12">
        <Card>
          <CardHeader className="items-center text-center">
            <BrandLogo size="sm" rounded className="mb-3" />
            <CardTitle>First-Run Main Admin Setup</CardTitle>
            <CardDescription>
              Create the single owner account (Login ID: <span className="font-mono font-semibold">VF-ADMIN-000</span>). This setup locks permanently once completed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="setup-name">Owner Full Name</Label>
                <Input id="setup-name" required value={setupName} onChange={(e) => setSetupName(e.target.value)} placeholder="e.g. Rajesh Sharma" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setup-email">Admin Email</Label>
                <Input id="setup-email" type="email" required value={setupEmail} onChange={(e) => setSetupEmail(e.target.value)} placeholder="owner@vittveda.com" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setup-mobile">Mobile Number (optional)</Label>
                <Input id="setup-mobile" value={setupMobile} onChange={(e) => setSetupMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setup-pw">Password (min 8 characters)</Label>
                <Input id="setup-pw" type="password" required minLength={8} value={setupPassword} onChange={(e) => setSetupPassword(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setup-confirm">Confirm Password</Label>
                <Input id="setup-confirm" type="password" required minLength={8} value={setupConfirm} onChange={(e) => setSetupConfirm(e.target.value)} />
              </div>
              {error ? <p className="rounded-lg border border-[#D95353]/25 bg-[#D95353]/10 px-3 py-2 text-xs text-[#B43838] dark:text-[#F49A9A]">{error}</p> : null}
              <Button type="submit" disabled={submitting} className="h-10 w-full">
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
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-[0_12px_40px_-16px_rgba(11,61,46,0.16)] lg:grid-cols-12">
        <div className="flex flex-col justify-between bg-[#0B3D2E] p-8 text-white sm:p-10 lg:col-span-5">
          <div>
            <BrandLogo size="lg" />
            <h1 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-white">
              Owner &amp; Main Admin Control Center.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              Full visibility across teams, loan pipelines, WhatsApp automation, lead integrations, commissions, and Cashfree billing.
            </p>
          </div>
          <div className="mt-10 space-y-3 border-t border-white/10 pt-6 text-xs text-white/75">
            <div className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Administrator-only permissions</div>
            <div className="flex items-center gap-2.5"><Wallet className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Commission &amp; payout reconciliation</div>
            <div className="flex items-center gap-2.5"><BarChart3 className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Organization-wide analytics &amp; exports</div>
          </div>
        </div>

        <div className="flex flex-col justify-center p-8 sm:p-10 lg:col-span-7">
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">Main Admin Sign In</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Sign in with your administrator Login ID or registered owner email.
              </p>
            </div>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-id">Admin Login ID or Email</Label>
                <Input
                  id="admin-id"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="VF-ADMIN-000 or owner email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-pw">Password</Label>
                <div className="relative">
                  <Input
                    id="admin-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error ? <p className="rounded-lg border border-[#D95353]/25 bg-[#D95353]/10 px-3 py-2 text-xs text-[#B43838] dark:text-[#F49A9A]">{error}</p> : null}
              <Button type="submit" disabled={submitting} className="h-10 w-full">
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Sign In as Main Admin
              </Button>
            </form>

            <div className="mt-8 space-y-2 border-t border-border pt-5 text-center text-xs text-muted-foreground">
              <div>Are you an employee? <Link href="/login" className="font-medium text-[#0B3D2E] hover:underline dark:text-[#2DBF91]">Use Employee Login</Link></div>
              <div>New DSA agency? <Link href="/register" className="font-medium text-[#16875D] hover:underline dark:text-[#2DBF91]">Start Free Trial</Link></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
