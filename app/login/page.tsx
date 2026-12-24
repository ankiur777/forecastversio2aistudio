'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth-context';
import { BrandLoadingScreen, DbSetupNotice } from '@/components/auth-guard';
import { BrandLogo } from '@/components/brand-logo';

export default function EmployeeLoginPage() {
  const router = useRouter();
  const { user, loading, dbSetupRequired, setSession, refresh } = useAuth();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotId, setForgotId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (loading) return <BrandLoadingScreen />;

  if (dbSetupRequired) {
    return (
      <div className="px-4 py-10">
        <DbSetupNotice onRetry={refresh} />
      </div>
    );
  }

  if (user && user.role !== 'Super Admin') {
    return (
      <div className="px-4 py-16">
        <Card className="mx-auto max-w-md text-center">
          <CardHeader className="items-center">
            <BrandLogo size="sm" rounded className="mb-3" />
            <CardTitle>Welcome back, {user.name}</CardTitle>
            <CardDescription>{user.login_id} · {user.designation || user.role}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link href={user.must_change_password ? '/change-password' : '/employee/dashboard'}>
                Open My Dashboard <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'vidhata-app',
        },
        credentials: 'include',
        body: JSON.stringify({ identifier, password, portal: 'employee' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Sign-in failed.');
        return;
      }
      setSession(data.user, data.token);
      router.push(data.redirect_to || '/employee/dashboard');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'vidhata-app',
        },
        credentials: 'include',
        body: JSON.stringify({ identifier: forgotId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not submit reset request.');
        return;
      }
      setInfo(data?.message || 'Reset request recorded.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-[0_12px_40px_-16px_rgba(11,61,46,0.16)] lg:grid-cols-12">
        <div className="flex flex-col justify-between bg-[#0B3D2E] p-8 text-white sm:p-10 lg:col-span-5">
          <div>
            <BrandLogo size="lg" />
            <h1 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-white">
              Your agency workspace for loans, leads, and payouts.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              Sign in to manage customer enquiries, log calls, check multi-bank eligibility, and track daily targets in one place.
            </p>
          </div>
          <div className="mt-10 space-y-3 border-t border-white/10 pt-6 text-xs text-white/75">
            <div className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Role-scoped CRM &amp; customer access</div>
            <div className="flex items-center gap-2.5"><Lock className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Encrypted sessions &amp; PostgreSQL RLS</div>
            <div className="flex items-center gap-2.5"><Users className="h-4 w-4 shrink-0 text-[#2DBF91]" /> Built for Indian DSA teams</div>
          </div>
        </div>

        <div className="flex flex-col justify-center p-8 sm:p-10 lg:col-span-7">
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-6">
              {mode === 'forgot' ? (
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#E5F7F0] text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#2DBF91]">
                  <KeyRound className="h-5 w-5" />
                </div>
              ) : null}
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {mode === 'login' ? 'Employee Sign In' : 'Reset Your Password'}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {mode === 'login'
                  ? 'Use your Employee Login ID (e.g. VF-EMP-001) or registered email.'
                  : 'Enter your Login ID or registered email to request a password reset.'}
              </p>
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-id">Employee Login ID or Email</Label>
                  <Input
                    id="emp-id"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="VF-EMP-001"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="emp-pw">Password</Label>
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(null); setInfo(null); }}
                      className="text-xs font-medium text-[#0B3D2E] hover:underline dark:text-[#2DBF91]"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="emp-pw"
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
                {error ? (
                  <p className="rounded-lg border border-[#D95353]/25 bg-[#D95353]/10 px-3 py-2 text-xs text-[#B43838] dark:text-[#F49A9A]">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" disabled={submitting} className="h-10 w-full">
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Sign In to Dashboard
                </Button>
              </form>
            ) : (
              <form onSubmit={handleForgot} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-id">Login ID or Email</Label>
                  <Input
                    id="forgot-id"
                    required
                    value={forgotId}
                    onChange={(e) => setForgotId(e.target.value)}
                    placeholder="VF-EMP-001 or email"
                  />
                </div>
                {error ? (
                  <p className="rounded-lg border border-[#D95353]/25 bg-[#D95353]/10 px-3 py-2 text-xs text-[#B43838] dark:text-[#F49A9A]">
                    {error}
                  </p>
                ) : null}
                {info ? (
                  <p className="rounded-lg border border-[#16875D]/25 bg-[#E5F7F0] px-3 py-2 text-xs text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]">
                    {info}
                  </p>
                ) : null}
                <Button type="submit" disabled={submitting} className="h-10 w-full">
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Submit Reset Request
                </Button>
                <Button type="button" variant="ghost" className="w-full" onClick={() => setMode('login')}>
                  Back to Employee Sign In
                </Button>
              </form>
            )}

            <div className="mt-8 space-y-2 border-t border-border pt-5 text-center text-xs text-muted-foreground">
              <div>Business Owner? <Link href="/admin-login" className="font-medium text-[#0B3D2E] hover:underline dark:text-[#2DBF91]">Use Main Admin Login</Link></div>
              <div>New DSA agency? <Link href="/register" className="font-medium text-[#16875D] hover:underline dark:text-[#2DBF91]">Start Free Trial</Link></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
