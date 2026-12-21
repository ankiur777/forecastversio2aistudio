'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Loader2, UserCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth-context';
import { DbSetupNotice } from '@/components/auth-guard';

export default function EmployeeLoginPage() {
  const router = useRouter();
  const { user, loading, dbSetupRequired, setSession, refresh } = useAuth();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [forgotId, setForgotId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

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

  if (user && user.role !== 'Super Admin') {
    return (
      <Card className="mx-auto my-12 max-w-md text-center">
        <CardHeader>
          <CardTitle>Welcome back, {user.name}</CardTitle>
          <CardDescription>{user.login_id} · {user.designation || user.role}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="bg-primary text-white hover:bg-primary/90">
            <Link href={user.must_change_password ? '/change-password' : '/employee/dashboard'}>
              Open My Dashboard <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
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
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            {mode === 'login' ? <UserCheck className="h-6 w-6" /> : <KeyRound className="h-6 w-6" />}
          </div>
          <CardTitle>{mode === 'login' ? 'Employee Login' : 'Reset Your Password'}</CardTitle>
          <CardDescription>
            {mode === 'login'
              ? 'Sign in with your assigned Employee Login ID (e.g. VF-EMP-001) or registered email.'
              : 'Enter your Login ID or registered email to request a password reset.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <Label htmlFor="emp-id">Employee Login ID or Email</Label>
                <Input
                  id="emp-id"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  placeholder="VF-EMP-001"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="emp-pw">Password</Label>
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(null); setInfo(null); }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="emp-pw"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
              {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
              <Button type="submit" disabled={submitting} className="w-full bg-emerald-600 text-white hover:bg-emerald-700">
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Sign In to Employee Dashboard
              </Button>
            </form>
          ) : (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <Label htmlFor="forgot-id">Login ID or Email</Label>
                <Input
                  id="forgot-id"
                  required
                  value={forgotId}
                  onChange={e => setForgotId(e.target.value)}
                  placeholder="VF-EMP-001 or email"
                />
              </div>
              {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
              {info ? <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{info}</p> : null}
              <Button type="submit" disabled={submitting} className="w-full bg-primary text-white hover:bg-primary/90">
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Submit Reset Request
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setMode('login')}>
                Back to Employee Login
              </Button>
            </form>
          )}

          <div className="space-y-1.5 border-t pt-4 text-center text-xs text-muted-foreground">
            <div>Business Owner? <Link href="/admin-login" className="font-medium text-primary hover:underline">Use Main Admin Login</Link></div>
            <div>New DSA agency? <Link href="/register" className="font-medium text-[#2563EB] hover:underline">Start Free Trial</Link></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
