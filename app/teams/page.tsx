'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, UserPlus, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type Team = { id: string; name: string; focus: string | null; manager_id: string | null; monthly_target_amount: number; is_active: boolean };
type Member = { id: string; name: string; employee_id: string | null; login_id: string | null; role: string; designation: string | null; is_active: boolean };
type Membership = { id: string; team_id: string; team_member_id: string };

function TeamsInner() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<Team[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [focus, setFocus] = useState('');
  const [managerId, setManagerId] = useState('');
  const [monthlyTarget, setMonthlyTarget] = useState('0');
  const [assignMemberId, setAssignMemberId] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/teams', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTeams(data.teams || []);
        setMembers(data.members || []);
        setMemberships(data.memberships || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  const memberById = useMemo(() => new Map(members.map(m => [m.id, m])), [members]);

  async function createTeam() {
    if (!name.trim()) return;
    const res = await apiFetch('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        focus,
        manager_id: managerId || null,
        monthly_target_amount: Number(monthlyTarget) || 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ title: 'Could not create team', description: data?.error || 'Error', variant: 'destructive' });
      return;
    }
    setCreateOpen(false);
    setName(''); setFocus(''); setManagerId(''); setMonthlyTarget('0');
    toast({ title: 'Team created' });
    load();
  }

  async function assignMember(teamId: string, memberId: string) {
    if (!memberId) return;
    const res = await apiFetch('/api/teams', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assign_member', team_id: teamId, team_member_id: memberId }),
    });
    if (res.ok) {
      toast({ title: 'Employee assigned / transferred' });
      setAssignMemberId(prev => ({ ...prev, [teamId]: '' }));
      load();
    }
  }

  async function updateLeader(teamId: string, leaderId: string) {
    const res = await apiFetch('/api/teams', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_team', team_id: teamId, manager_id: leaderId === 'none' ? null : leaderId }),
    });
    if (res.ok) {
      toast({ title: 'Team leader updated' });
      load();
    }
  }

  async function removeMember(teamId: string, memberId: string) {
    const res = await apiFetch('/api/teams', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'remove_member', team_id: teamId, team_member_id: memberId }),
    });
    if (res.ok) {
      toast({ title: 'Removed from team' });
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Team Management</h1>
          <p className="text-sm text-muted-foreground">Create loan teams, assign team leaders, and transfer employees between teams.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="bg-primary text-white hover:bg-primary/90">
          <Plus className="mr-2 h-4 w-4" /> New Team
        </Button>
      </div>

      {loading ? (
        <div className="py-16 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : teams.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">No teams yet. Create your first team (e.g. Home Loan Sales, Personal Loan Desk).</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map(team => {
            const teamMembers = memberships
              .filter(ms => ms.team_id === team.id)
              .map(ms => memberById.get(ms.team_member_id))
              .filter(Boolean) as Member[];

            return (
              <Card key={team.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> {team.name}</CardTitle>
                      <CardDescription>{team.focus || 'General Loan Advisory'} · Target: ₹{Number(team.monthly_target_amount || 0).toLocaleString('en-IN')}</CardDescription>
                    </div>
                    <Badge variant="secondary">{teamMembers.length} members</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label className="text-xs">Team Leader</Label>
                    <Select value={team.manager_id || 'none'} onValueChange={v => updateLeader(team.id, v)}>
                      <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned</SelectItem>
                        {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name} ({m.login_id || m.role})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">Assigned Employees</div>
                    {teamMembers.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No employees assigned yet.</p>
                    ) : teamMembers.map(m => (
                      <div key={m.id} className="flex items-center justify-between rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
                        <span>
                          <span className="font-medium text-foreground">{m.name}</span>
                          <span className="ml-2 font-mono text-primary">{m.login_id || ''}</span>
                        </span>
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-red-600" onClick={() => removeMember(team.id, m.id)}>
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2 border-t pt-3">
                    <Select value={assignMemberId[team.id] || ''} onValueChange={v => setAssignMemberId(p => ({ ...p, [team.id]: v }))}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Add / transfer employee..." /></SelectTrigger>
                      <SelectContent>
                        {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name} ({m.login_id || m.role})</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button size="sm" className="h-8" disabled={!assignMemberId[team.id]} onClick={() => assignMember(team.id, assignMemberId[team.id])}>
                      <UserPlus className="mr-1 h-3.5 w-3.5" /> Assign
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Create Team</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Team Name *</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Home Loan Desk" /></div>
            <div><Label>Focus Area</Label><Input value={focus} onChange={e => setFocus(e.target.value)} placeholder="Home Loan / LAP" /></div>
            <div>
              <Label>Team Leader</Label>
              <Select value={managerId || 'none'} onValueChange={v => setManagerId(v === 'none' ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="Select leader..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Monthly Target (₹)</Label><Input type="number" value={monthlyTarget} onChange={e => setMonthlyTarget(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createTeam} className="bg-primary text-white hover:bg-primary/90">Create Team</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TeamsPage() {
  return (
    <RequireAuth adminOnly>
      <TeamsInner />
    </RequireAuth>
  );
}
