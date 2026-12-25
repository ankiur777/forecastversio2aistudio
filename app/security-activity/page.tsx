'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { RequireAuth } from '@/components/auth-guard';
import { PrivateShell } from '@/components/private-shell';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

type AuditRow = {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  result: 'success' | 'failure' | 'blocked';
  ip_address: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

const ACTION_OPTIONS = [
  { value: 'all', label: 'All Actions' },
  { value: 'auth.login', label: 'Sign-In Attempts' },
  { value: 'auth.logout', label: 'Sign-Outs' },
  { value: 'auth.change_password', label: 'Password Changes' },
  { value: 'auth.password_reset_request', label: 'Password Reset Requests' },
  { value: 'employee.create', label: 'Employee Created' },
  { value: 'employee.role_change', label: 'Role Changes' },
  { value: 'employee.suspend', label: 'Employee Suspended' },
  { value: 'employee.deactivate', label: 'Employee Deactivated' },
  { value: 'employee.reset_password', label: 'Admin Password Reset' },
  { value: 'payment.refund', label: 'Payment Refunds' },
  { value: 'report.export', label: 'Report Exports' },
  { value: 'commission.export', label: 'Commission Exports' },
  { value: 'document.extract', label: 'Document Extractions' },
  { value: 'bank_verification.approve', label: 'Bank Rate Approvals' },
];

function ResultBadge({ result }: { result: AuditRow['result'] }) {
  if (result === 'success') {
    return (
      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
        Success
      </Badge>
    );
  }
  if (result === 'blocked') {
    return (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
        Blocked
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
      Failed
    </Badge>
  );
}

function SecurityActivityContent() {
  const { apiFetch } = useAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ failed_logins_24h: 0, blocked_events_24h: 0, exports_24h: 0 });
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resultFilter, setResultFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        result: resultFilter,
        action: actionFilter,
        limit: '150',
      });
      if (search.trim()) qs.set('q', search.trim());
      const res = await apiFetch(`/api/security/audit-logs?${qs.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not load security activity logs.');
        return;
      }
      setMigrationPending(Boolean(json.migration_pending));
      setLogs((json.logs || []) as AuditRow[]);
      setTotal(Number(json.total || 0));
      if (json.summary) setSummary(json.summary);
    } catch {
      setError('Network error while loading security activity.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, resultFilter, actionFilter, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-[#0B3D2E] dark:text-white">
            <ShieldCheck className="h-6 w-6 text-[#2DBF91]" />
            Security Activity
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only audit trail of logins, role changes, exports, refunds, and document processing.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadLogs} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {migrationPending && (
        <Alert className="border-amber-200 bg-amber-50 text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertTitle>Database migration required</AlertTitle>
          <AlertDescription>
            Run <code>supabase/migrations/20261224020000_security_hardening_rls_audit.sql</code> in your Supabase SQL
            Editor to activate the immutable <code>security_audit_logs</code> table and Phase 1 RLS hardening.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
              Failed Sign-Ins (24h)
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{summary.failed_logins_24h}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              Blocked Attempts (24h)
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{summary.blocked_events_24h}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5 text-[#2DBF91]" />
              Data Exports (24h)
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{summary.exports_24h}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-base">Recent Security Events</CardTitle>
              <CardDescription>{total} total recorded event{total === 1 ? '' : 's'} (immutable)</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search email, IP, action..."
                  className="pl-8"
                />
              </div>
              <Select value={actionFilter} onValueChange={setActionFilter}>
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Action" />
                </SelectTrigger>
                <SelectContent>
                  {ACTION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={resultFilter} onValueChange={setResultFilter}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Result" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Results</SelectItem>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="failure">Failed</SelectItem>
                  <SelectItem value="blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading security events...</p>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-[#2DBF91]" />
              <p className="text-sm font-medium text-foreground">No matching security events</p>
              <p className="text-xs">Events will appear here automatically as users sign in and perform sensitive actions.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Resource</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>IP Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {new Date(row.created_at).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium text-foreground">{row.actor_email || 'Anonymous'}</div>
                        {row.actor_role && <div className="text-muted-foreground">{row.actor_role}</div>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{row.action}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.resource_type ? `${row.resource_type}${row.resource_id ? `: ${row.resource_id}` : ''}` : '—'}
                      </TableCell>
                      <TableCell>
                        <ResultBadge result={row.result} />
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{row.ip_address || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SecurityActivityPage() {
  return (
    <RequireAuth adminOnly>
      <PrivateShell>
        <SecurityActivityContent />
      </PrivateShell>
    </RequireAuth>
  );
}
