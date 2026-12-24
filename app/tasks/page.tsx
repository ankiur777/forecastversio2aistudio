'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Loader2, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type Task = {
  id: string;
  title: string;
  description: string | null;
  assigned_to: string;
  due_date: string | null;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';
  team_members?: { name: string; login_id: string | null } | null;
};
type Member = { id: string; name: string; login_id: string | null };

function TasksInner() {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'Super Admin';

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/tasks', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTasks(data.tasks || []);
        setMembers(data.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  async function createTask() {
    if (!title.trim() || !assignedTo) {
      toast({ title: 'Missing details', description: 'Task name and employee are required.', variant: 'destructive' });
      return;
    }
    const res = await apiFetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description, assigned_to: assignedTo, due_date: dueDate || null, priority }),
    });
    if (res.ok) {
      setOpen(false);
      setTitle(''); setDescription(''); setAssignedTo(''); setDueDate(''); setPriority('Medium');
      toast({ title: 'Task assigned' });
      load();
    }
  }

  async function updateStatus(id: string, status: Task['status']) {
    const res = await apiFetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toast({ title: 'Status updated' });
      load();
    }
  }

  async function removeTask(id: string) {
    const res = await apiFetch(`/api/tasks?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Task deleted' });
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Task Management</h1>
          <p className="text-sm text-muted-foreground">
            {isOwner ? 'Assign and track employee tasks with due dates and priorities.' : 'View and update status of your assigned tasks.'}
          </p>
        </div>
        {isOwner ? (
          <Button onClick={() => setOpen(true)} className="bg-primary text-white hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" /> Assign Task
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><CheckSquare className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Tasks</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Task</TableHead>
                  {isOwner ? <TableHead>Assigned Employee</TableHead> : null}
                  <TableHead>Due Date</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  {isOwner ? <TableHead>Actions</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.length === 0 ? (
                  <TableRow><TableCell colSpan={isOwner ? 6 : 4} className="py-8 text-center text-sm text-muted-foreground">No tasks yet.</TableCell></TableRow>
                ) : tasks.map(t => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="font-medium text-foreground">{t.title}</div>
                      {t.description ? <div className="text-xs text-muted-foreground">{t.description}</div> : null}
                    </TableCell>
                    {isOwner ? (
                      <TableCell className="text-sm">
                        {t.team_members?.name || '—'}
                        <div className="font-mono text-xs text-muted-foreground">{t.team_members?.login_id || ''}</div>
                      </TableCell>
                    ) : null}
                    <TableCell className="text-sm">{t.due_date || '—'}</TableCell>
                    <TableCell>
                      <Badge className={
                        t.priority === 'Urgent' ? 'bg-red-100 text-red-700 hover:bg-red-100'
                        : t.priority === 'High' ? 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                        : 'bg-muted text-slate-700 hover:bg-muted'
                      }>{t.priority}</Badge>
                    </TableCell>
                    <TableCell>
                      <Select value={t.status} onValueChange={v => updateStatus(t.id, v as Task['status'])}>
                        <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pending">Pending</SelectItem>
                          <SelectItem value="In Progress">In Progress</SelectItem>
                          <SelectItem value="Completed">Completed</SelectItem>
                          {isOwner ? <SelectItem value="Cancelled">Cancelled</SelectItem> : null}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    {isOwner ? (
                      <TableCell>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-red-600" onClick={() => removeTask(t.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Assign Task</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Task Name *</Label><Input value={title} onChange={e => setTitle(e.target.value)} /></div>
            <div><Label>Description</Label><Textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} /></div>
            <div>
              <Label>Assigned Employee *</Label>
              <Select value={assignedTo} onValueChange={setAssignedTo}>
                <SelectTrigger><SelectValue placeholder="Select employee..." /></SelectTrigger>
                <SelectContent>
                  {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name} ({m.login_id || ''})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Due Date</Label><Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></div>
              <div>
                <Label>Priority</Label>
                <Select value={priority} onValueChange={v => setPriority(v as typeof priority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={createTask} className="bg-primary text-white hover:bg-primary/90">Assign Task</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TasksPage() {
  return (
    <RequireAuth>
      <TasksInner />
    </RequireAuth>
  );
}
