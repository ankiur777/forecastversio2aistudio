'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Phone, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOutgoing, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

export type EditableCallLog = {
  id?: string;
  lead_id: string;
  customer_name?: string;
  customer_mobile?: string | null;
  loan_category?: string | null;
  call_date?: string;
  direction?: string;
  outcome?: string;
  call_purpose?: string | null;
  interest_level?: string;
  summary?: string;
  next_action?: string | null;
  next_follow_up_date?: string | null;
  follow_up_status?: string | null;
};

const OUTCOMES = ['Connected', 'Not Answered', 'Busy', 'Switched Off', 'Wrong Number'];
const INTERESTS = ['Hot', 'Warm', 'Cold'];
const PURPOSES = [
  'Initial Enquiry',
  'Document Collection',
  'Eligibility Discussion',
  'Follow-up',
  'Application Update',
  'Sanction Discussion',
  'Disbursement Coordination',
  'Other',
];
const FU_STATUSES = ['Pending', 'Completed', 'Rescheduled', 'Not Required'];
const LOAN_CATEGORIES = [
  'Home Loan',
  'Personal Loan',
  'Business Loan',
  'Loan Against Property',
  'Mortgage Loan',
  'MSME Loan',
  'Working Capital Loan',
  'Loan Balance Transfer',
];

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export function LogCallDialog({
  open,
  onOpenChange,
  lead,
  existingCall,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lead: { id: string; customer_name: string; mobile?: string | null; loan_category?: string | null };
  existingCall?: EditableCallLog | null;
  onSaved?: () => void;
}) {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const [mobile, setMobile] = useState('');
  const [callDate, setCallDate] = useState('');
  const [direction, setDirection] = useState('Outgoing');
  const [outcome, setOutcome] = useState('Connected');
  const [purpose, setPurpose] = useState('Follow-up');
  const [loanCategory, setLoanCategory] = useState('Home Loan');
  const [interest, setInterest] = useState('Warm');
  const [summary, setSummary] = useState('');
  const [nextFollowUp, setNextFollowUp] = useState('');
  const [followUpStatus, setFollowUpStatus] = useState('Pending');

  useEffect(() => {
    if (!open) return;
    setMobile(existingCall?.customer_mobile || lead.mobile || '');
    setCallDate(toDatetimeLocal(existingCall?.call_date));
    setDirection(existingCall?.direction || 'Outgoing');
    setOutcome(existingCall?.outcome || 'Connected');
    setPurpose(existingCall?.call_purpose || 'Follow-up');
    setLoanCategory(existingCall?.loan_category || lead.loan_category || 'Home Loan');
    setInterest(
      existingCall?.interest_level === 'High'
        ? 'Hot'
        : existingCall?.interest_level === 'Low'
          ? 'Cold'
          : existingCall?.interest_level === 'Medium'
            ? 'Warm'
            : existingCall?.interest_level || 'Warm'
    );
    setSummary(existingCall?.summary || '');
    setNextFollowUp(existingCall?.next_follow_up_date ? toDatetimeLocal(existingCall.next_follow_up_date) : '');
    setFollowUpStatus(existingCall?.follow_up_status || 'Pending');
  }, [open, existingCall, lead]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!summary.trim()) {
      toast({ title: 'Call notes required', description: 'Please enter a short summary of the call.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(existingCall?.id);
      const res = await apiFetch('/api/calls', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: existingCall?.id } : {}),
          lead_id: lead.id,
          customer_mobile: mobile.trim(),
          call_date: callDate ? new Date(callDate).toISOString() : new Date().toISOString(),
          direction,
          outcome,
          call_purpose: purpose,
          loan_category: loanCategory,
          interest_level: interest,
          summary: summary.trim(),
          next_follow_up_date: nextFollowUp ? new Date(nextFollowUp).toISOString() : null,
          follow_up_status: followUpStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Could not save call log', description: data?.error || 'Please try again.', variant: 'destructive' });
        return;
      }
      toast({ title: isEdit ? 'Call log updated' : 'Call logged successfully' });
      onOpenChange(false);
      onSaved?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-primary" />
            {existingCall?.id ? 'Edit Call Log' : 'Log a Call'}
          </DialogTitle>
          <DialogDescription>
            Manual call logging for <span className="font-medium text-foreground">{lead.customer_name}</span>. Assigned employee: {user?.name || 'Current user'}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="call-mobile">Customer Mobile</Label>
              <Input id="call-mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="10-digit mobile" />
            </div>
            <div>
              <Label htmlFor="call-datetime">Call Date &amp; Time</Label>
              <Input id="call-datetime" type="datetime-local" value={callDate} onChange={(e) => setCallDate(e.target.value)} />
            </div>
            <div>
              <Label>Call Direction</Label>
              <Select value={direction} onValueChange={setDirection}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Outgoing">Outgoing</SelectItem>
                  <SelectItem value="Incoming">Incoming</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Call Outcome</Label>
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OUTCOMES.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Call Purpose</Label>
              <Select value={purpose} onValueChange={setPurpose}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PURPOSES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Loan Category</Label>
              <Select value={loanCategory} onValueChange={setLoanCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LOAN_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Customer Interest</Label>
              <Select value={interest} onValueChange={setInterest}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INTERESTS.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Follow-up Status</Label>
              <Select value={followUpStatus} onValueChange={setFollowUpStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FU_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="call-notes">Call Notes *</Label>
            <Textarea
              id="call-notes"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summarize what the customer discussed, concerns, or promised documents..."
              required
            />
          </div>

          <div>
            <Label htmlFor="call-followup">Next Follow-up Date &amp; Time</Label>
            <Input
              id="call-followup"
              type="datetime-local"
              value={nextFollowUp}
              onChange={(e) => setNextFollowUp(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {existingCall?.id ? 'Save Changes' : 'Save Call Log'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type AnalyticsResp = {
  calls: Array<{
    id: string;
    lead_id: string;
    call_date: string;
    direction: string;
    outcome: string;
    interest_level: string;
    summary: string;
    call_purpose?: string | null;
    employee_name?: string | null;
    follow_up_status?: string | null;
    next_follow_up_date?: string | null;
    leads?: { customer_name: string; mobile: string } | Array<{ customer_name: string; mobile: string }> | null;
  }>;
  analytics: {
    total_calls: number;
    daily_calls: number;
    connected_calls: number;
    missed_calls: number;
    connection_rate: number;
    followups_completed: number;
    pending_followups: number;
  };
  members: Array<{ id: string; name: string; employee_id: string }>;
  leads: Array<{ id: string; customer_name: string; mobile: string; loan_category: string }>;
};

export function CallAnalyticsCard() {
  const { user, apiFetch } = useAuth();
  const isOwner = user?.role === 'Super Admin';
  const [data, setData] = useState<AnalyticsResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [employeeId, setEmployeeId] = useState('all');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dialogLead, setDialogLead] = useState<{ id: string; customer_name: string; mobile?: string; loan_category?: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (isOwner && employeeId && employeeId !== 'all') qs.set('employee_id', employeeId);
      if (search.trim()) qs.set('q', search.trim());
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiFetch(`/api/calls?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isOwner, employeeId, search, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const a = data?.analytics;

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Phone className="h-4 w-4 text-primary" /> Call Analytics &amp; Recent Logs
          </CardTitle>
          <CardDescription>Manual CRM call tracking, connection rates, and follow-up completion.</CardDescription>
        </div>
        {(data?.leads || []).length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setDialogLead(data!.leads[0])}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Quick Log Call
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Daily Calls', value: a?.daily_calls ?? 0, icon: PhoneCall },
            { label: 'Connected Calls', value: a?.connected_calls ?? 0, icon: PhoneIncoming },
            { label: 'Connection Rate', value: `${a?.connection_rate ?? 0}%`, icon: PhoneOutgoing },
            { label: 'Follow-ups Done', value: a?.followups_completed ?? 0, icon: Phone },
            { label: 'Pending Follow-ups', value: a?.pending_followups ?? 0, icon: PhoneMissed },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{m.label}</span>
                <m.icon className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1 text-xl font-bold">{loading ? '—' : m.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          {isOwner ? (
            <div className="w-44">
              <Label className="text-xs">Employee</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
                  {(data?.members || []).map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="w-48">
            <Label className="text-xs">Customer / Notes</Label>
            <Input className="h-8 text-xs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer..." />
          </div>
          <div>
            <Label className="text-xs">From</Label>
            <Input className="h-8 text-xs" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input className="h-8 text-xs" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          {loading ? (
            <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : (data?.calls || []).length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">No calls logged for the selected filters.</p>
          ) : (
            (data?.calls || []).slice(0, 6).map((c) => {
              const lead = Array.isArray(c.leads) ? c.leads[0] : c.leads;
              return (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs">
                  <div>
                    <div className="font-medium text-foreground">
                      {lead?.customer_name || 'Customer'} · {c.direction} · {c.call_purpose || 'Call'}
                    </div>
                    <div className="text-muted-foreground line-clamp-1">{c.summary}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{c.outcome}</Badge>
                    <Badge variant="secondary">{c.interest_level}</Badge>
                    <span className="text-muted-foreground">{new Date(c.call_date).toLocaleDateString('en-IN')}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>

      {dialogLead ? (
        <LogCallDialog
          open={Boolean(dialogLead)}
          onOpenChange={(v) => { if (!v) setDialogLead(null); }}
          lead={dialogLead}
          onSaved={load}
        />
      ) : null}
    </Card>
  );
}
