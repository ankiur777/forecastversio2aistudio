'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Columns3, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';

const PIPELINE_STATUSES = [
  'New Lead', 'Contact Pending', 'Contacted', 'Interested', 'Documents Pending',
  'Documents Received', 'Eligibility Checked', 'Bank Recommended', 'Application Submitted',
  'Login Completed', 'Under Bank Processing', 'Query Raised', 'Sanctioned',
  'Disbursement Pending', 'Disbursed', 'Rejected', 'Not Interested', 'Follow-up Required',
];

const WIN_STATUSES = new Set(['Sanctioned', 'Disbursed']);
const LOSE_STATUSES = new Set(['Rejected', 'Not Interested']);

type Lead = {
  id: string; customer_name: string; mobile: string; loan_category: string;
  required_loan_amount: number; assigned_to: string | null; priority: string;
  status: string; next_follow_up_date: string | null;
};

type TeamMember = { id: string; name: string };

export default function PipelinePage() {
  const { toast } = useToast();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignedFilter, setAssignedFilter] = useState('All');

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      setError('Database not configured.');
      setLoading(false);
      return;
    }
    const [leadsRes, teamRes] = await Promise.all([
      supabase.from('leads').select('id, customer_name, mobile, loan_category, required_loan_amount, assigned_to, priority, status, next_follow_up_date').eq('is_archived', false).limit(500),
      supabase.from('team_members').select('id, name').eq('is_active', true).order('name'),
    ]);
    if (leadsRes.error) setError(leadsRes.error.message);
    else {
      setLeads((leadsRes.data || []) as Lead[]);
      setError(null);
    }
    if (!teamRes.error) setTeam(teamRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const teamById = useMemo(() => new Map(team.map(t => [t.id, t.name])), [team]);

  const byStatus = useMemo(() => {
    const map = new Map<string, Lead[]>(PIPELINE_STATUSES.map(s => [s, []]));
    for (const l of leads) {
      if (assignedFilter !== 'All') {
        if (assignedFilter === 'Unassigned' && l.assigned_to) continue;
        if (assignedFilter !== 'Unassigned' && l.assigned_to !== assignedFilter) continue;
      }
      map.get(l.status)?.push(l);
    }
    return map;
  }, [leads, assignedFilter]);

  async function moveStatus(lead: Lead, newStatus: string) {
    if (newStatus === lead.status) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', lead.id);
    if (error) {
      toast({ title: 'Move failed', description: error.message, variant: 'destructive' });
      return;
    }
    await supabase.from('lead_status_history').insert({
      lead_id: lead.id, old_status: lead.status, new_status: newStatus,
    });
    await supabase.from('crm_activity_logs').insert({
      lead_id: lead.id, activity_type: 'Status Change',
      description: `Moved from "${lead.status}" to "${newStatus}" in pipeline`,
    });
    toast({ title: `${lead.customer_name} moved to "${newStatus}"` });
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Columns3 className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" /> Lead Pipeline
          </h1>
          <p className="text-sm text-muted-foreground">{leads.length} leads across {PIPELINE_STATUSES.length} pipeline stages — change a stage from any card; every move is recorded in history.</p>
        </div>
        <Select value={assignedFilter} onValueChange={setAssignedFilter}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Assignees</SelectItem>
            <SelectItem value="Unassigned">Unassigned</SelectItem>
            {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error ? <Card className="border-red-200 bg-red-50"><CardContent className="py-3 text-sm text-red-700">{error}</CardContent></Card> : null}

      {loading ? (
        <div className="py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {PIPELINE_STATUSES.map(status => {
            const items = byStatus.get(status) || [];
            const isWin = WIN_STATUSES.has(status);
            const isLose = LOSE_STATUSES.has(status);
            return (
              <div key={status} className="w-64 shrink-0">
                <div className={`mb-2 flex items-center justify-between rounded-lg border bg-white px-3 py-2 ${
                  isWin ? 'border-emerald-200 bg-emerald-50' : isLose ? 'border-red-200 bg-red-50' : ''
                }`}>
                  <span className="text-xs font-semibold">{status}</span>
                  <Badge variant="outline" className="text-xs">{items.length}</Badge>
                </div>
                <div className="space-y-2 rounded-lg bg-muted/40 p-2 min-h-24">
                  {items.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">Empty</p>
                  ) : items.map(l => (
                    <div key={l.id} className="rounded-lg border bg-white p-2.5 shadow-sm">
                      <Link href={`/crm/leads/${l.id}`} className="text-sm font-medium text-primary hover:underline">{l.customer_name}</Link>
                      <div className="mt-0.5 text-xs text-muted-foreground">{l.mobile}</div>
                      <div className="mt-1 text-xs">₹{Number(l.required_loan_amount).toLocaleString('en-IN')} · {l.loan_category}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge className={
                          l.priority === 'Hot' ? 'bg-red-100 text-red-700 hover:bg-red-100 text-[10px]'
                          : l.priority === 'Urgent' ? 'bg-purple-100 text-purple-700 hover:bg-purple-100 text-[10px]'
                          : l.priority === 'Warm' ? 'bg-amber-100 text-amber-700 hover:bg-amber-100 text-[10px]'
                          : 'bg-muted text-slate-600 hover:bg-muted text-[10px]'
                        }>{l.priority}</Badge>
                        <span className="text-[10px] text-muted-foreground">{l.assigned_to ? teamById.get(l.assigned_to) || '—' : 'Unassigned'}</span>
                      </div>
                      <Select value={l.status} onValueChange={v => moveStatus(l, v)}>
                        <SelectTrigger className="mt-2 h-7 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>{PIPELINE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
