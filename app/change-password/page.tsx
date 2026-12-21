'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';

function ChangePasswordInner() {
  const router = useRouter();
  const { user, setSession, apiFetch } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not update password.');
        return;
      }
      setSession(data.user, data.token);
      setSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      router.push(data.redirect_to || (user?.role === 'Super Admin' ? '/management' : '/employee/dashboard'));
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle>{user?.must_change_password ? 'Set Your New Password' : 'Change Password'}</CardTitle>
          <CardDescription>
            {user?.must_change_password
              ? 'For security, please replace your temporary password before continuing to your dashboard.'
              : `Update the password for ${user?.login_id}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="cur-pw">Current / Temporary Password</Label>
              <Input id="cur-pw" type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="new-pw">New Password (min 8 characters)</Label>
              <Input id="new-pw" type="password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="cfm-pw">Confirm New Password</Label>
              <Input id="cfm-pw" type="password" required minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
            </div>
            {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
            {success ? <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{success}</p> : null}
            <Button type="submit" disabled={saving} className="w-full bg-primary text-white hover:bg-primary/90">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <RequireAuth allowPasswordChangePending>
      <ChangePasswordInner />
    </RequireAuth>
  );
}
