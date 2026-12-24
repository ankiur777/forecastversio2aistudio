'use client';

import Link from 'next/link';
import { Suspense, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function AcceptInviteInner() {
  const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ login_id: string; role: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/accept-invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'vidhata-app',
        },
        body: JSON.stringify({ token, new_password: password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not set password.');
        return;
      }
      setDone({ login_id: data.login_id, role: data.role });
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <Card className="mx-auto my-12 max-w-md text-center">
        <CardHeader>
          <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-[#16875D] dark:text-[#2DBF91]" />
          <CardTitle>Password Activated</CardTitle>
          <CardDescription>
            Your account <span className="font-mono font-semibold">{done.login_id}</span> is ready.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full bg-primary text-white hover:bg-primary/90">
            <Link href={done.role === 'Super Admin' ? '/admin-login' : '/login'}>
              Proceed to Sign In
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#16875D] dark:text-[#2DBF91]">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle>Activate Account / Reset Password</CardTitle>
          <CardDescription>Choose a strong password for your Vidhata Finance login.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="invite-token">One-Time Invitation Token</Label>
              <Input id="invite-token" required value={token} onChange={e => setToken(e.target.value)} placeholder="Paste token from invite link" />
            </div>
            <div>
              <Label htmlFor="inv-pw">New Password (min 8 characters)</Label>
              <Input id="inv-pw" type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="inv-cfm">Confirm Password</Label>
              <Input id="inv-cfm" type="password" required minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} />
            </div>
            {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
            <Button type="submit" disabled={submitting} className="w-full bg-[#16875D] text-white hover:bg-[#0B3D2E]">
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Password &amp; Activate
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div className="py-24 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>}>
      <AcceptInviteInner />
    </Suspense>
  );
}
