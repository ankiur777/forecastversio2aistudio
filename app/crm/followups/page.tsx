'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlarmClock, CalendarClock, CheckCircle2, ListTodo, Loader2, PhoneCall } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';
import { LogCallDialog } from '@/components/calls/log-call-dialog';

type Reminder = {
  id: string; lead_id: string; due_date: string; due_time: string | null;
  follow_up_type: string; description: string | null; status: string;
};

type LeadName = { id: string; customer_name: string; mobile: string };

export default function FollowupsPage() {
  const { toast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [leadNames, setLeadNames] = useState<Map<string, LeadName>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [callLead, setCallLead] = useState<LeadName | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      setError('Database not configured.');
      setLoading(false);
      return;
    }
    const [remRes, leadsRes] = await Promise.all([
      supabase.from('follow_up_reminders').select('*').order('due_date', { ascending: true }).limit(500),
      supabase.from('leads').select('id, customer_name, mobile').limit(500),
    ]);
    if (remRes.error) setError(remRes.error.message);
    else {
      setReminders(remRes.data as Reminder[]);
      setError(null);
    }
    if (!leadsRes.error) setLeadNames(new Map((leadsRes.data || []).map((l: LeadName) => [l.id, l])));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = new Date().toISOString().slice(0, 10);
  const pending = useMemo(() => reminders.filter(r => r.status === 'Pending'), [reminders]);
  const overdue = useMemo(() => pending.filter(r => r.due_date < today), [pending, today]);
  const todays = useMemo(() => pending.filter(r => r.due_date === today), [pending, today]);
  const upcoming = useMemo(() => pending.filter(r => r.due_date > today), [pending, today]);
  const completed = useMemo(() => reminders.filter(r => r.status !== 'Pending'), [reminders]);

  async function complete(id: string) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from('follow_up_reminders').update({ status: 'Completed' }).eq('id', id);
    if (error) toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    else {
      toast({ title: 'Follow-up marked completed' });
      load();
    }
  }

  const section = (title: string, icon: React.ReactNode, items: Reminder[], tone?: string, highlight = false) => (
    <Card className={highlight && items.length > 0 ? 'border-red-300' : ''}>
      <CardHeader>
        <CardTitle className={`flex items-center gap-2 text-base ${tone || ''}`}>{icon} {title} ({items.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing here.</p>
        ) : (
          <div className="space-y-2">
            {items.map(r => {
              const lead = leadNames.get(r.lead_id);
              return (
                <div key={r.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm ${r.status === 'Completed' ? 'bg-muted/40' : ''}`}>
                  <div>
                    <div>
                      {lead ? (
                        <Link href={`/crm/leads/${r.lead_id}`} className="font-medium text-primary hover:underline">{lead.customer_name}</Link>
                      ) : (
                        <span className="font-medium">Customer record removed</span>
                      )}
                      <span className="text-muted-foreground"> · {r.follow_up_type}</span>
                    </div>
                    {r.description ? <div className="text-muted-foreground">{r.description}</div> : null}
                    <div className="text-xs text-muted-foreground">Due {r.due_date} {r.due_time || ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {lead ? (
                      <Button size="sm" variant="outline" onClick={() => setCallLead(lead)}>
                        <PhoneCall className="mr-1.5 h-3.5 w-3.5" /> Log Call
                      </Button>
                    ) : null}
                    {r.status === 'Pending' ? (
                      <Button size="sm" variant="outline" onClick={() => complete(r.id)}>Mark Done</Button>
                    ) : (
                      <Badge variant="secondary">{r.status}</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (loading) return <div className="py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Follow-ups</h1>
        <p className="text-sm text-muted-foreground">Today&rsquo;s calls, overdue escalations and scheduled reminders across all customers.</p>
      </div>
      {error ? <Card className="border-red-200 bg-red-50"><CardContent className="py-3 text-sm text-red-700">{error}</CardContent></Card> : null}
      {section('Overdue Follow-ups — act now', <AlarmClock className="h-4 w-4 text-red-600" />, overdue, 'text-red-600', true)}
      {section('Today', <CalendarClock className="h-4 w-4" />, todays)}
      {section('Upcoming', <ListTodo className="h-4 w-4" />, upcoming)}
      {section('Completed / Cancelled', <CheckCircle2 className="h-4 w-4" />, completed)}
      {callLead ? (
        <LogCallDialog
          open={Boolean(callLead)}
          onOpenChange={(v) => { if (!v) setCallLead(null); }}
          lead={{ id: callLead.id, customer_name: callLead.customer_name, mobile: callLead.mobile }}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}
