'use client';

import { useCallback, useEffect, useState } from 'react';
import { Clock, Loader2, LogIn, LogOut } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type AttendanceRecord = {
  id: string;
  team_member_id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  working_hours: number | null;
  status: 'Present' | 'Absent' | 'Half Day' | 'Leave';
  notes: string | null;
  team_members?: { name: string; login_id: string | null } | null;
};
type Member = { id: string; name: string; login_id: string | null };

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';

function AttendanceInner() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'Super Admin';
  const today = new Date().toISOString().slice(0, 10);

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [month, setMonth] = useState(today.slice(0, 7));

  const [markMember, setMarkMember] = useState('');
  const [markDate, setMarkDate] = useState(today);
  const [markStatus, setMarkStatus] = useState<'Present' | 'Absent' | 'Half Day' | 'Leave'>('Present');
  const [markNotes, setMarkNotes] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/attendance?month=${encodeURIComponent(month)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRecords(data.records || []);
        setMembers(data.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, month]);

  useEffect(() => { load(); }, [load]);

  const myToday = records.find(
    r => r.team_member_id === user?.team_member_id && r.attendance_date === today
  );

  async function punch(action: 'check_in' | 'check_out') {
    setActing(true);
    try {
      const res = await apiFetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Attendance failed', description: data?.error || 'Error', variant: 'destructive' });
        return;
      }
      toast({ title: action === 'check_in' ? 'Checked in' : 'Checked out' });
      load();
    } finally {
      setActing(false);
    }
  }

  async function markAttendance() {
    if (!markMember) return;
    setActing(true);
    try {
      const res = await apiFetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark',
          team_member_id: markMember,
          attendance_date: markDate,
          status: markStatus,
          notes: markNotes,
        }),
      });
      if (res.ok) {
        toast({ title: 'Attendance updated' });
        setMarkNotes('');
        load();
      }
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Attendance Management</h1>
          <p className="text-sm text-muted-foreground">
            {isOwner ? 'View and manage daily attendance across all employees.' : 'Track your daily check-in, check-out, and working hours.'}
          </p>
        </div>
        <Input type="month" value={month} onChange={e => setMonth(e.target.value)} className="w-44" />
      </div>

      {!isOwner ? (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <div className="text-sm font-semibold text-foreground">Today ({today})</div>
              <div className="text-xs text-muted-foreground">
                Check-in: {fmtTime(myToday?.check_in_at || null)} · Check-out: {fmtTime(myToday?.check_out_at || null)} · Hours: {myToday?.working_hours ?? '—'}
              </div>
            </div>
            <div className="flex gap-2">
              <Button disabled={acting || Boolean(myToday?.check_in_at)} onClick={() => punch('check_in')} className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
                <LogIn className="mr-2 h-4 w-4" /> Check In
              </Button>
              <Button disabled={acting || !myToday?.check_in_at || Boolean(myToday?.check_out_at)} variant="outline" onClick={() => punch('check_out')}>
                <LogOut className="mr-2 h-4 w-4" /> Check Out
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mark / Override Employee Attendance</CardTitle>
            <CardDescription>Record Present, Absent, Half Day, or Leave for any employee.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-5">
            <div>
              <Label className="text-xs">Employee</Label>
              <Select value={markMember} onValueChange={setMarkMember}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Date</Label><Input type="date" value={markDate} onChange={e => setMarkDate(e.target.value)} className="mt-1" /></div>
            <div>
              <Label className="text-xs">Status</Label>
              <Select value={markStatus} onValueChange={v => setMarkStatus(v as typeof markStatus)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Present">Present</SelectItem>
                  <SelectItem value="Absent">Absent</SelectItem>
                  <SelectItem value="Half Day">Half Day</SelectItem>
                  <SelectItem value="Leave">Leave</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Notes</Label><Input value={markNotes} onChange={e => setMarkNotes(e.target.value)} className="mt-1" placeholder="Optional note" /></div>
            <div className="flex items-end"><Button className="w-full bg-primary text-white hover:bg-primary/90" disabled={acting || !markMember} onClick={markAttendance}>Save</Button></div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Clock className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Attendance Log ({month})</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Date</TableHead>
                  {isOwner ? <TableHead>Employee</TableHead> : null}
                  <TableHead>Check-In</TableHead>
                  <TableHead>Check-Out</TableHead>
                  <TableHead>Working Hours</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow><TableCell colSpan={isOwner ? 7 : 6} className="py-8 text-center text-sm text-muted-foreground">No attendance records for this month.</TableCell></TableRow>
                ) : records.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm">{r.attendance_date}</TableCell>
                    {isOwner ? (
                      <TableCell className="text-sm">
                        {r.team_members?.name || '—'}
                        <div className="font-mono text-xs text-muted-foreground">{r.team_members?.login_id || ''}</div>
                      </TableCell>
                    ) : null}
                    <TableCell className="text-sm">{fmtTime(r.check_in_at)}</TableCell>
                    <TableCell className="text-sm">{fmtTime(r.check_out_at)}</TableCell>
                    <TableCell className="text-sm">{r.working_hours != null ? `${r.working_hours} hrs` : '—'}</TableCell>
                    <TableCell>
                      <Badge className={
                        r.status === 'Present' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100'
                        : r.status === 'Half Day' ? 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                        : r.status === 'Leave' ? 'bg-[#E5F7F0] text-[#0B3D2E] hover:bg-[#E5F7F0] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]'
                        : 'bg-red-100 text-red-700 hover:bg-red-100'
                      }>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.notes || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AttendancePage() {
  return (
    <RequireAuth>
      <AttendanceInner />
    </RequireAuth>
  );
}
