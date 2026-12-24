'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check, Copy, Edit, KeyRound, Loader2, Plus, ShieldCheck, UserCheck, UserX, Users,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type EmployeeRow = {
  out_id: string;
  out_login_id: string;
  out_email: string;
  out_role: string;
  out_account_status: string;
  out_must_change_password: boolean;
  out_last_login_at: string | null;
  out_created_at: string;
  out_team_member_id: string | null;
  out_name: string | null;
  out_employee_id: string | null;
  out_phone: string | null;
  out_department: string | null;
  out_designation: string | null;
  out_is_active: boolean | null;
  out_monthly_target_amount: number | null;
  out_daily_call_target: number | null;
  out_reporting_manager_id: string | null;
  out_joined_on: string | null;
  out_commission_pct: number | null;
};

type Team = { id: string; name: string; focus: string | null; manager_id: string | null; is_active: boolean };
type Membership = { id: string; team_id: string; team_member_id: string };
type AuditLog = { id: string; actor_login_id: string | null; action: string; entity_id: string | null; created_at: string };

const emptyCreate = {
  name: '', email: '', phone: '', role: 'Sales Executive', designation: 'Loan Officer',
  department: 'Sales', team_id: '', reporting_manager_id: '', joined_on: new Date().toISOString().slice(0, 10),
  monthly_target_amount: '5000000', daily_call_target: '50', commission_pct: '0.5', temp_password: '',
};

function EmployeesInner() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyCreate });
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [editForm, setEditForm] = useState({ ...emptyCreate });

  const [resetTarget, setResetTarget] = useState<EmployeeRow | null>(null);
  const [resetTempPw, setResetTempPw] = useState('');

  const [inviteModal, setInviteModal] = useState<{ login_id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/employees', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEmployees(data.employees || []);
        setTeams(data.teams || []);
        setMemberships(data.memberships || []);
        setAuditLogs(data.audit_logs || []);
      } else {
        toast({ title: 'Could not load employees', description: data?.error || 'Error', variant: 'destructive' });
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, toast]);

  useEffect(() => { load(); }, [load]);

  const teamById = useMemo(() => new Map(teams.map(t => [t.id, t.name])), [teams]);
  const teamOfMember = useMemo(() => {
    const m = new Map<string, string>();
    for (const ms of memberships) m.set(ms.team_member_id, ms.team_id);
    return m;
  }, [memberships]);
  const managerById = useMemo(
    () => new Map(employees.filter(e => e.out_team_member_id).map(e => [e.out_team_member_id!, e.out_name || e.out_login_id])),
    [employees]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(e =>
      (e.out_name || '').toLowerCase().includes(q) ||
      (e.out_login_id || '').toLowerCase().includes(q) ||
      (e.out_email || '').toLowerCase().includes(q) ||
      (e.out_designation || '').toLowerCase().includes(q)
    );
  }, [employees, search]);

  async function createEmployee() {
    if (!form.name.trim() || !form.email.trim()) {
      toast({ title: 'Missing fields', description: 'Full name and email are required.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          team_id: form.team_id || null,
          reporting_manager_id: form.reporting_manager_id || null,
          monthly_target_amount: Number(form.monthly_target_amount) || 0,
          daily_call_target: Number(form.daily_call_target) || 50,
          commission_pct: Number(form.commission_pct) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Creation failed', description: data?.error || 'Error', variant: 'destructive' });
        return;
      }
      setCreateOpen(false);
      setForm({ ...emptyCreate });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setInviteModal({
        login_id: data.login_id,
        url: `${origin}/accept-invite?token=${encodeURIComponent(data.invite_token)}`,
      });
      toast({ title: 'Employee created', description: `Assigned Login ID: ${data.login_id}` });
      load();
    } finally {
      setSaving(false);
    }
  }

  function openEdit(emp: EmployeeRow) {
    setEditing(emp);
    setEditForm({
      name: emp.out_name || '',
      email: emp.out_email,
      phone: emp.out_phone || '',
      role: emp.out_role,
      designation: emp.out_designation || '',
      department: emp.out_department || '',
      team_id: emp.out_team_member_id ? teamOfMember.get(emp.out_team_member_id) || '' : '',
      reporting_manager_id: emp.out_reporting_manager_id || '',
      joined_on: emp.out_joined_on || '',
      monthly_target_amount: String(emp.out_monthly_target_amount ?? 0),
      daily_call_target: String(emp.out_daily_call_target ?? 50),
      commission_pct: String(emp.out_commission_pct ?? 0),
      temp_password: '',
    });
  }

  async function saveEdit() {
    if (!editing?.out_team_member_id) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/employees/${editing.out_team_member_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          name: editForm.name,
          phone: editForm.phone,
          role: editForm.role,
          designation: editForm.designation,
          department: editForm.department,
          team_id: editForm.team_id || null,
          reporting_manager_id: editForm.reporting_manager_id || null,
          joined_on: editForm.joined_on || null,
          monthly_target_amount: Number(editForm.monthly_target_amount) || 0,
          daily_call_target: Number(editForm.daily_call_target) || 50,
          commission_pct: Number(editForm.commission_pct) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Update failed', description: data?.error || 'Error', variant: 'destructive' });
        return;
      }
      setEditing(null);
      toast({ title: 'Employee updated' });
      load();
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(emp: EmployeeRow, action: 'activate' | 'deactivate' | 'suspend') {
    const res = await apiFetch(`/api/employees/${emp.out_team_member_id || emp.out_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, login_id: emp.out_login_id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ title: 'Status update failed', description: data?.error || 'Error', variant: 'destructive' });
      return;
    }
    toast({ title: `Account ${action}d`, description: `${emp.out_login_id} history preserved.` });
    load();
  }

  async function handleResetPassword() {
    if (!resetTarget) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/employees/${resetTarget.out_team_member_id || resetTarget.out_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset_password',
          login_id: resetTarget.out_login_id,
          temp_password: resetTempPw || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Reset failed', description: data?.error || 'Error', variant: 'destructive' });
        return;
      }
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setResetTarget(null);
      setResetTempPw('');
      setInviteModal({
        login_id: resetTarget.out_login_id,
        url: `${origin}/accept-invite?token=${encodeURIComponent(data.invite_token)}`,
      });
      toast({ title: 'Password reset link generated', description: `${resetTarget.out_login_id} must change password on next login.` });
      load();
    } finally {
      setSaving(false);
    }
  }

  const activeCount = employees.filter(e => e.out_account_status === 'Active' || e.out_account_status === 'Invited').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Employee Management</h1>
          <p className="text-sm text-muted-foreground">
            Create employee logins (VF-EMP-001+), assign teams &amp; reporting managers, reset passwords, and preserve full history on deactivation.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="bg-primary text-white hover:bg-primary/90">
          <Plus className="mr-2 h-4 w-4" /> Add Employee
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Total Accounts</div><div className="text-2xl font-bold">{employees.length}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Active / Invited</div><div className="text-2xl font-bold text-[#16875D] dark:text-[#2DBF91]">{activeCount}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Inactive / Suspended</div><div className="text-2xl font-bold text-slate-600">{employees.length - activeCount}</div></CardContent></Card>
        <Card><CardContent className="py-3"><div className="text-xs text-muted-foreground">Teams</div><div className="text-2xl font-bold">{teams.length}</div></CardContent></Card>
      </div>

      <div className="flex items-center gap-3">
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, Login ID, email, or designation..." className="max-w-sm" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Employee Directory</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Employee / Login ID</TableHead>
                  <TableHead>Role &amp; Designation</TableHead>
                  <TableHead>Team / Manager</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Monthly Target</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">No employee accounts found.</TableCell></TableRow>
                ) : filtered.map(emp => {
                  const tId = emp.out_team_member_id ? teamOfMember.get(emp.out_team_member_id) : undefined;
                  const isOwner = emp.out_role === 'Super Admin';
                  return (
                    <TableRow key={emp.out_id}>
                      <TableCell>
                        <div className="font-medium text-foreground">{emp.out_name || 'Main Admin'}</div>
                        <div className="font-mono text-xs text-primary">{emp.out_login_id}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{emp.out_designation || emp.out_role}</div>
                        <div className="text-xs text-muted-foreground">{emp.out_role}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{tId ? teamById.get(tId) || '—' : emp.out_department || '—'}</div>
                        <div className="text-xs text-muted-foreground">
                          {emp.out_reporting_manager_id ? `Mgr: ${managerById.get(emp.out_reporting_manager_id) || '—'}` : 'No manager'}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs">{emp.out_email}</div>
                        <div className="text-xs text-muted-foreground">{emp.out_phone || '—'}</div>
                      </TableCell>
                      <TableCell className="text-sm">
                        ₹{Number(emp.out_monthly_target_amount || 0).toLocaleString('en-IN')}
                        <div className="text-xs text-muted-foreground">Comm: {emp.out_commission_pct ?? 0}%</div>
                      </TableCell>
                      <TableCell>
                        <Badge className={
                          emp.out_account_status === 'Active' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                          : emp.out_account_status === 'Invited' ? 'bg-[#E5F7F0] text-[#0B3D2E] hover:bg-[#E5F7F0] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]'
                          : 'bg-muted text-slate-600 hover:bg-muted'
                        }>
                          {emp.out_account_status}
                        </Badge>
                        {emp.out_must_change_password ? (
                          <div className="mt-1 text-[10px] text-amber-700">Password change pending</div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {!isOwner ? (
                            <>
                              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => openEdit(emp)}>
                                <Edit className="mr-1 h-3 w-3" /> Edit
                              </Button>
                              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setResetTarget(emp)}>
                                <KeyRound className="mr-1 h-3 w-3" /> Reset PW
                              </Button>
                              {emp.out_account_status === 'Inactive' || emp.out_account_status === 'Suspended' ? (
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-[#16875D] dark:text-[#2DBF91]" onClick={() => changeStatus(emp, 'activate')}>
                                  <UserCheck className="mr-1 h-3 w-3" /> Activate
                                </Button>
                              ) : (
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-red-600" onClick={() => changeStatus(emp, 'deactivate')}>
                                  <UserX className="mr-1 h-3 w-3" /> Deactivate
                                </Button>
                              )}
                            </>
                          ) : (
                            <Badge variant="outline" className="border-primary/30 text-primary"><ShieldCheck className="mr-1 h-3 w-3" /> Owner</Badge>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Account Audit Log</CardTitle>
          <CardDescription>Tracks account creations, password resets, profile edits, and status changes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5 text-xs">
          {auditLogs.length === 0 ? (
            <p className="text-muted-foreground">No audit entries yet.</p>
          ) : auditLogs.slice(0, 12).map(log => (
            <div key={log.id} className="flex flex-wrap items-center justify-between border-b py-1.5 last:border-0">
              <span>
                <span className="font-medium text-foreground">{log.action}</span>
                {log.entity_id ? <span className="ml-2 font-mono text-primary">{log.entity_id}</span> : null}
                <span className="ml-2 text-muted-foreground">by {log.actor_login_id || 'system'}</span>
              </span>
              <span className="text-muted-foreground">{new Date(log.created_at).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Create Employee Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Employee Account</DialogTitle>
            <DialogDescription>Generates a unique Employee ID &amp; Login ID (e.g. VF-EMP-001) and forces a password change on first login.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Full Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div><Label>Email *</Label><Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
            <div><Label>Mobile Number</Label><Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} /></div>
            <div>
              <Label>Role</Label>
              <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sales Executive">Sales Executive</SelectItem>
                  <SelectItem value="Sales Manager">Sales Manager</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Designation</Label><Input value={form.designation} onChange={e => setForm(f => ({ ...f, designation: e.target.value }))} placeholder="Loan Officer" /></div>
            <div><Label>Joining Date</Label><Input type="date" value={form.joined_on} onChange={e => setForm(f => ({ ...f, joined_on: e.target.value }))} /></div>
            <div>
              <Label>Assigned Team</Label>
              <Select value={form.team_id || 'none'} onValueChange={v => setForm(f => ({ ...f, team_id: v === 'none' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {teams.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Reporting Manager</Label>
              <Select value={form.reporting_manager_id || 'none'} onValueChange={v => setForm(f => ({ ...f, reporting_manager_id: v === 'none' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {employees.filter(e => e.out_team_member_id).map(e => (
                    <SelectItem key={e.out_team_member_id!} value={e.out_team_member_id!}>{e.out_name || e.out_login_id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Monthly Target (₹)</Label><Input type="number" value={form.monthly_target_amount} onChange={e => setForm(f => ({ ...f, monthly_target_amount: e.target.value }))} /></div>
            <div><Label>Commission Rate (%)</Label><Input type="number" step="0.05" value={form.commission_pct} onChange={e => setForm(f => ({ ...f, commission_pct: e.target.value }))} /></div>
            <div className="sm:col-span-2">
              <Label>Initial Temporary Password (optional, min 8 chars)</Label>
              <Input type="password" value={form.temp_password} onChange={e => setForm(f => ({ ...f, temp_password: e.target.value }))} placeholder="Leave blank to issue a one-time invitation link only" />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createEmployee} disabled={saving} className="bg-primary text-white hover:bg-primary/90">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create Employee
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Employee Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Employee — {editing?.out_login_id}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Full Name</Label><Input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div><Label>Mobile</Label><Input value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} /></div>
            <div><Label>Designation</Label><Input value={editForm.designation} onChange={e => setEditForm(f => ({ ...f, designation: e.target.value }))} /></div>
            <div>
              <Label>Role</Label>
              <Select value={editForm.role} onValueChange={v => setEditForm(f => ({ ...f, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sales Executive">Sales Executive</SelectItem>
                  <SelectItem value="Sales Manager">Sales Manager</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Team</Label>
              <Select value={editForm.team_id || 'none'} onValueChange={v => setEditForm(f => ({ ...f, team_id: v === 'none' ? '' : v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {teams.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Reporting Manager</Label>
              <Select value={editForm.reporting_manager_id || 'none'} onValueChange={v => setEditForm(f => ({ ...f, reporting_manager_id: v === 'none' ? '' : v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {employees.filter(e => e.out_team_member_id && e.out_team_member_id !== editing?.out_team_member_id).map(e => (
                    <SelectItem key={e.out_team_member_id!} value={e.out_team_member_id!}>{e.out_name || e.out_login_id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Monthly Target (₹)</Label><Input type="number" value={editForm.monthly_target_amount} onChange={e => setEditForm(f => ({ ...f, monthly_target_amount: e.target.value }))} /></div>
            <div><Label>Commission Rate (%)</Label><Input type="number" step="0.05" value={editForm.commission_pct} onChange={e => setEditForm(f => ({ ...f, commission_pct: e.target.value }))} /></div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving} className="bg-primary text-white hover:bg-primary/90">Save Changes</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={o => !o && setResetTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password — {resetTarget?.out_login_id}</DialogTitle>
            <DialogDescription>Issues a one-time reset link (7-day expiry) and requires a password change on next sign-in.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>New Temporary Password (optional, min 8 chars)</Label>
              <Input type="password" value={resetTempPw} onChange={e => setResetTempPw(e.target.value)} placeholder="Leave blank for link-only reset" />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button onClick={handleResetPassword} disabled={saving} className="bg-primary text-white hover:bg-primary/90">Generate Reset</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* One-time Invite Link Modal */}
      <Dialog open={Boolean(inviteModal)} onOpenChange={o => { if (!o) { setInviteModal(null); setCopied(false); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Share One-Time Account Link</DialogTitle>
            <DialogDescription>
              Login ID: <span className="font-mono font-semibold text-primary">{inviteModal?.login_id}</span>. Share this secure link with the employee so they can set their own password (single use, valid 7 days).
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={inviteModal?.url || ''} className="font-mono text-xs" />
            <Button
              variant="outline"
              onClick={() => {
                if (inviteModal?.url) {
                  navigator.clipboard?.writeText(inviteModal.url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
            >
              {copied ? <Check className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function EmployeesPage() {
  return (
    <RequireAuth adminOnly>
      <EmployeesInner />
    </RequireAuth>
  );
}
