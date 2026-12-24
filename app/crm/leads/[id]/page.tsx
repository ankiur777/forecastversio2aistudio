'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, CalendarDays, FileText, FileUp, Loader2, MessageSquare, NotebookPen, Pencil, Phone, Plus, Trash2, Upload, Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { PRODUCT_OPTIONS } from '@/lib/products';
import { AiLeadActions } from '@/components/ai/ai-lead-actions';
import { AiDocumentClassifier } from '@/components/ai/ai-document-classifier';
import { LogCallDialog, type EditableCallLog } from '@/components/calls/log-call-dialog';
import { WhatsAppPanel } from '@/components/whatsapp/whatsapp-panel';

type Lead = {
  id: string; customer_name: string; mobile: string; alternate_mobile: string | null;
  email: string | null; city: string | null; state: string | null; pincode: string | null;
  lead_source: string; loan_category: string; required_loan_amount: number;
  employment_type: string | null; monthly_income: number | null; cibil_score: number | null;
  priority: string; status: string; next_follow_up_date: string | null; created_at: string;
  capture_channel?: string | null; campaign_name?: string | null; campaign_id?: string | null;
  ad_set_id?: string | null; ad_id?: string | null; landing_page?: string | null;
  utm_source?: string | null; utm_medium?: string | null; utm_campaign?: string | null;
  duplicate_review_required?: boolean; enquiry_count?: number;
};

type CallLog = {
  id: string;
  lead_id?: string;
  call_date: string;
  call_time: string | null;
  direction?: string | null;
  duration_minutes: number | null;
  call_type: string | null;
  call_purpose?: string | null;
  loan_category?: string | null;
  customer_mobile?: string | null;
  employee_id?: string | null;
  employee_name?: string | null;
  follow_up_status?: string | null;
  created_by?: string | null;
  outcome: string;
  interest_level: string | null;
  summary: string | null;
  next_action: string | null;
  next_follow_up_date: string | null;
};
type MeetingLog = { id: string; meeting_date: string; meeting_time: string | null; location: string | null; meeting_type: string; notes: string | null; outcome: string | null; next_action: string | null };
type Note = { id: string; title: string; description: string; created_by: string | null; created_at: string };
type Reminder = { id: string; due_date: string; due_time: string | null; follow_up_type: string; description: string | null; status: string };
type Doc = { id: string; file_name: string; category: string; verification_status: string; verification_remarks: string | null; storage_path: string; uploaded_by: string | null; created_at: string };
type Application = { id: string; bank_name: string; product_name: string | null; application_status: string; applied_amount: number | null; approved_amount: number | null; interest_rate: number | null; rejection_reason: string | null; disbursement_status: string; notes: string | null };
type CalcRun = { id: string; calculator_type: string; inputs: Record<string, unknown>; results: Record<string, unknown>; notes: string | null; created_at: string };
type Activity = { id: string; activity_type: string; description: string; performed_by: string | null; created_at: string };

const CALL_OUTCOMES = ['Connected', 'Not Reachable', 'Busy', 'Switched Off', 'Call Back Requested', 'Interested', 'Not Interested', 'Wrong Number'];
const DOC_CATEGORIES = ['PAN Card', 'Aadhaar Card', 'Salary Slips', 'Bank Statements', 'ITR', 'GST Documents', 'Property Documents', 'Other KYC', 'Other Supporting Document'];

export default function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [calls, setCalls] = useState<CallLog[]>([]);
  const [meetings, setMeetings] = useState<MeetingLog[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [calcs, setCalcs] = useState<CalcRun[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);

  const [busy, setBusy] = useState(false);
  const [logCallOpen, setLogCallOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<EditableCallLog | null>(null);
  const { user } = useAuth();

  const loadAll = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      setError('Database not configured.');
      setLoading(false);
      return;
    }
    const [leadRes, callsRes, meetRes, notesRes, remRes, docsRes, appRes, calcRes, actRes] = await Promise.all([
      supabase.from('leads').select('*').eq('id', id).maybeSingle(),
      supabase.from('call_logs').select('*').eq('lead_id', id).order('call_date', { ascending: false }),
      supabase.from('meeting_logs').select('*').eq('lead_id', id).order('meeting_date', { ascending: false }),
      supabase.from('customer_notes').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
      supabase.from('follow_up_reminders').select('*').eq('lead_id', id).order('due_date', { ascending: true }),
      supabase.from('customer_documents').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
      supabase.from('loan_applications').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
      supabase.from('calculator_history').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
      supabase.from('crm_activity_logs').select('*').eq('lead_id', id).order('created_at', { ascending: false }).limit(30),
    ]);
    if (leadRes.error || !leadRes.data) {
      setError(leadRes.error?.message || 'Customer not found.');
      setLoading(false);
      return;
    }
    setLead(leadRes.data as Lead);
    if (!callsRes.error) setCalls(callsRes.data as CallLog[]);
    if (!meetRes.error) setMeetings(meetRes.data as MeetingLog[]);
    if (!notesRes.error) setNotes(notesRes.data as Note[]);
    if (!remRes.error) setReminders(remRes.data as Reminder[]);
    if (!docsRes.error) setDocs(docsRes.data as Doc[]);
    if (!appRes.error) setApplications(appRes.data as Application[]);
    if (!calcRes.error) setCalcs(calcRes.data as CalcRun[]);
    if (!actRes.error) setActivity(actRes.data as Activity[]);
    setError(null);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function addRecord(table: string, payload: Record<string, unknown>, message: string) {
    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const { error } = await supabase.from(table).insert({ lead_id: id, ...payload });
      if (error) throw new Error(error.message);
      await supabase.from('crm_activity_logs').insert({ lead_id: id, activity_type: message, description: message });
      toast({ title: message });
      loadAll();
    } catch (e) {
      toast({ title: 'Failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }

  async function uploadDoc(file: File, category: string) {
    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const path = `customer-docs/${id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: upErr } = await supabase.storage.from('customer-documents').upload(path, file, { upsert: false });
      if (upErr) throw new Error('Upload failed: ' + upErr.message);
      const { error } = await supabase.from('customer_documents').insert({
        lead_id: id, file_name: file.name, storage_path: path, category, uploaded_by: 'admin',
      });
      if (error) throw new Error(error.message);
      toast({ title: 'Document uploaded', description: 'Stored privately; access restricted to authorized users.' });
      loadAll();
    } catch (e) {
      toast({ title: 'Upload failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (error || !lead) {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="py-6 text-sm text-red-700">{error || 'Customer not found.'}</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" onClick={() => router.push('/crm/leads')} className="mb-1 -ml-2">
            <ArrowLeft className="mr-1 h-4 w-4" /> All Leads
          </Button>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{lead.customer_name}</h1>
          <p className="text-sm text-muted-foreground">
            {lead.mobile} · {lead.city || '—'}, {lead.state || '—'} · Source: {lead.lead_source}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge className="bg-primary/10 text-primary hover:bg-primary/10">{lead.status}</Badge>
            <Badge variant="outline">{lead.priority} priority</Badge>
            <Badge variant="secondary">{lead.loan_category}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { setEditingCall(null); setLogCallOpen(true); }}>
            <Phone className="mr-2 h-4 w-4" /> Log Call
          </Button>
          <Button asChild size="sm" variant="outline" className="border-emerald-300 text-emerald-800 hover:bg-emerald-50">
            <a href={`/forecast?lead=${lead.id}&mode=upload`}>
              <FileUp className="mr-2 h-4 w-4" /> Upload &amp; Forecast
            </a>
          </Button>
          <Button asChild size="sm" className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
            <a href={`/calculators?lead=${lead.id}&calc=home-eligibility`}>
              <Wallet className="mr-2 h-4 w-4" /> Open Loan Calculators
            </a>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="personal">
        <TabsList className="flex-wrap">
          <TabsTrigger value="personal">Personal &amp; Financial</TabsTrigger>
          <TabsTrigger value="requirements">Loan Requirements</TabsTrigger>
          <TabsTrigger value="applications">Applications ({applications.length})</TabsTrigger>
          <TabsTrigger value="calls">Calls ({calls.length})</TabsTrigger>
          <TabsTrigger value="whatsapp"><MessageSquare className="mr-1 h-3.5 w-3.5" /> WhatsApp</TabsTrigger>
          <TabsTrigger value="meetings">Meetings ({meetings.length})</TabsTrigger>
          <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
          <TabsTrigger value="followups">Follow-ups ({reminders.filter(r => r.status === 'Pending').length})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({docs.length})</TabsTrigger>
          <TabsTrigger value="calculators">Calculations ({calcs.length})</TabsTrigger>
          <TabsTrigger value="ai">AI Copilot</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Personal Details</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Name</span><div className="font-medium">{lead.customer_name}</div></div>
                <div><span className="text-muted-foreground">Mobile</span><div className="font-medium">{lead.mobile}</div></div>
                <div><span className="text-muted-foreground">Alternate</span><div className="font-medium">{lead.alternate_mobile || '—'}</div></div>
                <div><span className="text-muted-foreground">Email</span><div className="font-medium">{lead.email || '—'}</div></div>
                <div><span className="text-muted-foreground">Address</span><div className="font-medium">{[lead.city, lead.state, lead.pincode].filter(Boolean).join(', ') || '—'}</div></div>
                <div><span className="text-muted-foreground">Employment</span><div className="font-medium">{lead.employment_type || '—'}</div></div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Financial Details</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Monthly Income</span><div className="font-medium">{lead.monthly_income ? '₹' + Number(lead.monthly_income).toLocaleString('en-IN') : '—'}</div></div>
                <div><span className="text-muted-foreground">Annual Income</span><div className="font-medium">{lead.monthly_income ? '₹' + (Number(lead.monthly_income) * 12).toLocaleString('en-IN') : '—'}</div></div>
                <div><span className="text-muted-foreground">CIBIL Score</span><div className="font-medium">{lead.cibil_score ?? '—'}</div></div>
                <div><span className="text-muted-foreground">Existing EMIs</span><div className="font-medium">Update via calls/notes</div></div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="requirements" className="mt-4 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Loan Requirements</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
              <div><span className="text-muted-foreground">Loan Category</span><div className="font-medium">{lead.loan_category}</div></div>
              <div><span className="text-muted-foreground">Required Amount</span><div className="font-medium">₹{Number(lead.required_loan_amount).toLocaleString('en-IN')}</div></div>
              <div><span className="text-muted-foreground">Next Follow-up</span><div className="font-medium">{lead.next_follow_up_date || '—'}</div></div>
              <div><span className="text-muted-foreground">Lead Created</span><div className="font-medium">{new Date(lead.created_at).toLocaleDateString('en-IN')}</div></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                Source &amp; Campaign Attribution
                {lead.duplicate_review_required ? <Badge variant="destructive" className="text-[10px]">Duplicate Review</Badge> : null}
                {(lead.enquiry_count || 1) > 1 ? <Badge variant="outline" className="text-[10px]">{lead.enquiry_count} enquiries</Badge> : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs lg:grid-cols-4">
              <div><span className="text-muted-foreground">Lead Source</span><div className="font-medium">{lead.lead_source}</div></div>
              <div><span className="text-muted-foreground">Capture Channel</span><div className="font-medium capitalize">{lead.capture_channel || 'Manual'}</div></div>
              <div><span className="text-muted-foreground">Campaign</span><div className="font-medium">{lead.campaign_name || lead.utm_campaign || '—'}</div></div>
              <div><span className="text-muted-foreground">UTM Source / Medium</span><div className="font-medium">{[lead.utm_source, lead.utm_medium].filter(Boolean).join(' / ') || '—'}</div></div>
              <div><span className="text-muted-foreground">Campaign ID</span><div className="font-mono">{lead.campaign_id || '—'}</div></div>
              <div><span className="text-muted-foreground">Ad Set / Ad ID</span><div className="font-mono">{[lead.ad_set_id, lead.ad_id].filter(Boolean).join(' / ') || '—'}</div></div>
              <div className="col-span-2"><span className="text-muted-foreground">Landing Page</span><div className="truncate font-mono">{lead.landing_page || '—'}</div></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="applications" className="mt-4">
          <ApplicationsTab applications={applications} busy={busy} onAdd={payload => addRecord('loan_applications', payload, 'Application recorded')} />
        </TabsContent>

        <TabsContent value="calls" className="mt-4">
          <CallsTab
            calls={calls}
            currentUserId={user?.uid || null}
            currentTeamMemberId={user?.team_member_id || null}
            isAdmin={user?.role === 'Super Admin'}
            onNewCall={() => { setEditingCall(null); setLogCallOpen(true); }}
            onEditCall={(c) => {
              setEditingCall({
                id: c.id,
                lead_id: lead.id,
                customer_mobile: c.customer_mobile || lead.mobile,
                loan_category: c.loan_category || lead.loan_category,
                call_date: c.call_date,
                direction: c.direction || c.call_type || 'Outgoing',
                outcome: c.outcome,
                call_purpose: c.call_purpose || 'Follow-up',
                interest_level: c.interest_level || 'Warm',
                summary: c.summary || '',
                next_action: c.next_action,
                next_follow_up_date: c.next_follow_up_date,
                follow_up_status: c.follow_up_status || 'Pending',
              });
              setLogCallOpen(true);
            }}
          />
        </TabsContent>

        <TabsContent value="whatsapp" className="mt-4">
          <WhatsAppPanel
            lead={{
              id: lead.id,
              customer_name: lead.customer_name,
              mobile: lead.mobile,
              loan_category: lead.loan_category,
              required_loan_amount: lead.required_loan_amount,
              status: lead.status,
            }}
          />
        </TabsContent>

        <TabsContent value="meetings" className="mt-4">
          <MeetingsTab meetings={meetings} busy={busy} onAdd={payload => addRecord('meeting_logs', payload, 'Meeting recorded')} />
        </TabsContent>

        <TabsContent value="notes" className="mt-4">
          <NotesTab notes={notes} busy={busy} onAdd={payload => addRecord('customer_notes', payload, 'Note added')} />
        </TabsContent>

        <TabsContent value="followups" className="mt-4">
          <FollowupsTab reminders={reminders} busy={busy} onAdd={payload => addRecord('follow_up_reminders', payload, 'Follow-up scheduled')} onReload={loadAll} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4 space-y-4">
          <DocumentsTab docs={docs} busy={busy} onUpload={uploadDoc} onReload={loadAll} />
          <AiDocumentClassifier defaultLoanCategory={lead.loan_category} />
        </TabsContent>

        <TabsContent value="ai" className="mt-4">
          <AiLeadActions leadId={lead.id} customerName={lead.customer_name} />
        </TabsContent>

        <TabsContent value="calculators" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Calculator Runs</CardTitle>
              <CardDescription>Calculations stored against this customer</CardDescription>
            </CardHeader>
            <CardContent>
              {calcs.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No saved calculations yet. Open Loan Calculators and use &ldquo;Save to Customer&rdquo;.
                </p>
              ) : (
                <div className="space-y-2">
                  {calcs.map(c => (
                    <div key={c.id} className="rounded-lg border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{c.calculator_type}</span>
                        <span className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="mt-1 text-muted-foreground">
                        {Object.entries(c.results || {}).slice(0, 4).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}
                      </div>
                      {c.notes ? <div className="mt-1 italic text-muted-foreground">&ldquo;{c.notes}&rdquo;</div> : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timeline" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Activity Timeline</CardTitle></CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No activity recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {activity.map(a => (
                    <div key={a.id} className="flex gap-3 text-sm">
                      <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      <div>
                        <div className="font-medium">{a.activity_type}</div>
                        <div className="text-muted-foreground">{a.description}</div>
                        <div className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString('en-IN')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LogCallDialog
        open={logCallOpen}
        onOpenChange={setLogCallOpen}
        lead={{ id: lead.id, customer_name: lead.customer_name, mobile: lead.mobile, loan_category: lead.loan_category }}
        existingCall={editingCall}
        onSaved={loadAll}
      />
    </div>
  );
}

function CallsTab({
  calls,
  currentUserId,
  currentTeamMemberId,
  isAdmin,
  onNewCall,
  onEditCall,
}: {
  calls: CallLog[];
  currentUserId: string | null;
  currentTeamMemberId: string | null;
  isAdmin: boolean;
  onNewCall: () => void;
  onEditCall: (call: CallLog) => void;
}) {
  const connected = calls.filter(c => ['Connected', 'Interested', 'Call Back Requested', 'Callback Requested', 'Documents Promised', 'Converted'].includes(c.outcome)).length;
  const missed = calls.filter(c => ['Not Answered', 'Not Reachable', 'No Answer', 'Busy', 'Switched Off', 'Wrong Number'].includes(c.outcome)).length;
  const latest = calls[0] || null;
  const nextFollowup = calls.filter(c => c.next_follow_up_date && c.follow_up_status !== 'Completed').sort((a, b) => (a.next_follow_up_date || '').localeCompare(b.next_follow_up_date || ''))[0];

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base flex items-center gap-2"><Phone className="h-4 w-4" /> Call History</CardTitle>
          <CardDescription>Chronological manual call logs, outcomes, and follow-up schedule.</CardDescription>
        </div>
        <Button size="sm" onClick={onNewCall}><Plus className="mr-2 h-4 w-4" /> Log Call</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg border p-2.5"><div className="text-[11px] text-muted-foreground">Total Calls</div><div className="text-lg font-bold">{calls.length}</div></div>
          <div className="rounded-lg border p-2.5"><div className="text-[11px] text-muted-foreground">Connected</div><div className="text-lg font-bold text-[#16875D] dark:text-[#2DBF91]">{connected}</div></div>
          <div className="rounded-lg border p-2.5"><div className="text-[11px] text-muted-foreground">Missed / Unanswered</div><div className="text-lg font-bold text-amber-700">{missed}</div></div>
          <div className="rounded-lg border p-2.5"><div className="text-[11px] text-muted-foreground">Last Contact</div><div className="text-xs font-semibold">{latest ? new Date(latest.call_date).toLocaleDateString('en-IN') : '—'}</div></div>
          <div className="rounded-lg border p-2.5"><div className="text-[11px] text-muted-foreground">Next Follow-up</div><div className="text-xs font-semibold">{nextFollowup?.next_follow_up_date ? new Date(nextFollowup.next_follow_up_date).toLocaleDateString('en-IN') : '—'}</div></div>
        </div>

        {latest?.summary ? (
          <div className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Last Call Notes:</span> {latest.summary}
            {latest.employee_name ? <span> · Logged by {latest.employee_name}</span> : null}
          </div>
        ) : null}

        {calls.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No calls logged yet.</p>
        ) : (
          <div className="space-y-2">
            {calls.map(c => {
              const canEdit = isAdmin || (currentUserId && c.created_by === currentUserId) || (currentTeamMemberId && c.employee_id === currentTeamMemberId);
              return (
                <div key={c.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{c.direction || c.call_type || 'Call'} · {c.outcome}</span>
                      {c.call_purpose ? <Badge variant="outline" className="text-[10px]">{c.call_purpose}</Badge> : null}
                      {c.interest_level ? <Badge variant="secondary" className="text-[10px]">{c.interest_level}</Badge> : null}
                      {c.follow_up_status ? <Badge variant="outline" className="text-[10px]">FU: {c.follow_up_status}</Badge> : null}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{new Date(c.call_date).toLocaleString('en-IN')}{c.employee_name ? ` · ${c.employee_name}` : ''}</span>
                      {canEdit ? (
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onEditCall(c)} aria-label="Edit call log">
                          <Pencil className="h-3 w-3" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {c.summary ? <div className="mt-1 text-muted-foreground">{c.summary}</div> : null}
                  {c.next_follow_up_date ? (
                    <div className="mt-1 text-xs text-primary">Next Follow-up: {new Date(c.next_follow_up_date).toLocaleString('en-IN')}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MeetingsTab({ meetings, busy, onAdd }: { meetings: MeetingLog[]; busy: boolean; onAdd: (p: Record<string, unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ meeting_date: '', meeting_time: '11:00', location: '', meeting_type: 'Offline', notes: '', outcome: '', next_action: '' });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Meetings</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm"><Plus className="mr-2 h-4 w-4" /> Schedule Meeting</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Schedule a Meeting</DialogTitle></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Date *</Label><Input type="date" value={form.meeting_date} onChange={e => setForm(f => ({ ...f, meeting_date: e.target.value }))} /></div>
              <div><Label>Time</Label><Input type="time" value={form.meeting_time} onChange={e => setForm(f => ({ ...f, meeting_time: e.target.value }))} /></div>
              <div><Label>Type</Label><Select value={form.meeting_type} onValueChange={v => setForm(f => ({ ...f, meeting_type: v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Online">Online</SelectItem><SelectItem value="Offline">Offline</SelectItem></SelectContent></Select></div>
              <div><Label>Location</Label><Input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Branch / video link" /></div>
              <div className="sm:col-span-2"><Label>Notes</Label><Textarea rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
            </div>
            <Button className="mt-2 w-full bg-primary text-white hover:bg-primary/90" disabled={busy || !form.meeting_date}
              onClick={() => { onAdd(form); setOpen(false); }}>
              Save Meeting
            </Button>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {meetings.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No meetings scheduled yet.</p>
        ) : (
          <div className="space-y-2">
            {meetings.map(m => (
              <div key={m.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{m.meeting_type} meeting · {m.location || '—'}</span>
                  <span className="text-xs text-muted-foreground">{m.meeting_date} {m.meeting_time || ''}</span>
                </div>
                {m.notes ? <div className="mt-1 text-muted-foreground">{m.notes}</div> : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NotesTab({ notes, busy, onAdd }: { notes: Note[]; busy: boolean; onAdd: (p: Record<string, unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '' });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2"><NotebookPen className="h-4 w-4" /> Notes &amp; Remarks</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm"><Plus className="mr-2 h-4 w-4" /> Add Note</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add Note</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title *</Label><Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></div>
              <div><Label>Description *</Label><Textarea rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
            </div>
            <Button className="mt-2 w-full bg-primary text-white hover:bg-primary/90" disabled={busy || !form.title || !form.description}
              onClick={() => { onAdd(form); setForm({ title: '', description: '' }); setOpen(false); }}>
              Save Note
            </Button>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {notes.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No notes yet.</p>
        ) : (
          <div className="space-y-2">
            {notes.map(n => (
              <div key={n.id} className="rounded-lg border p-3 text-sm">
                <div className="font-medium">{n.title}</div>
                <div className="mt-0.5 text-muted-foreground">{n.description}</div>
                <div className="mt-1 text-xs text-muted-foreground">By {n.created_by || 'admin'} · {new Date(n.created_at).toLocaleString('en-IN')}</div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FollowupsTab({ reminders, busy, onAdd, onReload }: { reminders: Reminder[]; busy: boolean; onAdd: (p: Record<string, unknown>) => void; onReload: () => void }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ due_date: '', due_time: '10:00', follow_up_type: 'Call', description: '' });
  const today = new Date().toISOString().slice(0, 10);
  const pending = reminders.filter(r => r.status === 'Pending');
  const overdue = pending.filter(r => r.due_date < today);
  const todays = pending.filter(r => r.due_date === today);
  const upcoming = pending.filter(r => r.due_date > today);

  async function complete(id: string) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from('follow_up_reminders').update({ status: 'Completed' }).eq('id', id);
    if (error) toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Follow-up completed' }); onReload(); }
  }

  const section = (title: string, items: Reminder[], tone?: string) => (
    <div>
      <div className={`text-xs font-semibold uppercase tracking-wide ${tone || 'text-muted-foreground'}`}>{title} ({items.length})</div>
      {items.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">None.</p> : (
        <div className="mt-2 space-y-2">
          {items.map(r => (
            <div key={r.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm ${overdue.includes(r) ? 'border-red-200 bg-red-50' : ''}`}>
              <div>
                <span className="font-medium">{r.follow_up_type}</span> — {r.description || 'Follow-up'}
                <div className="text-xs text-muted-foreground">Due {r.due_date} {r.due_time || ''}</div>
              </div>
              {r.status === 'Pending' ? (
                <Button size="sm" variant="outline" onClick={() => complete(r.id)}>Mark Done</Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">Follow-up Reminders</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm"><Plus className="mr-2 h-4 w-4" /> Schedule Follow-up</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Schedule Follow-up</DialogTitle></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Date *</Label><Input type="date" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} /></div>
              <div><Label>Time</Label><Input type="time" value={form.due_time} onChange={e => setForm(f => ({ ...f, due_time: e.target.value }))} /></div>
              <div><Label>Type</Label><Select value={form.follow_up_type} onValueChange={v => setForm(f => ({ ...f, follow_up_type: v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Call', 'Meeting', 'WhatsApp', 'Email', 'Site Visit', 'Other'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
              <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
            </div>
            <Button className="mt-2 w-full bg-primary text-white hover:bg-primary/90" disabled={busy || !form.due_date}
              onClick={() => { onAdd(form); setOpen(false); }}>
              Schedule
            </Button>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-5">
        {overdue.length > 0 ? section('Overdue — action needed', overdue, 'text-red-600') : null}
        {section('Today', todays)}
        {section('Upcoming', upcoming)}
        {section('Completed / Cancelled', reminders.filter(r => r.status !== 'Pending'))}
      </CardContent>
    </Card>
  );
}

function DocumentsTab({ docs, busy, onUpload, onReload }: { docs: Doc[]; busy: boolean; onUpload: (f: File, category: string) => void; onReload: () => void }) {
  const { toast } = useToast();
  const supabase = getSupabase();
  const [category, setCategory] = useState(DOC_CATEGORIES[0]);
  const [file, setFile] = useState<File | null>(null);

  async function download(doc: Doc) {
    if (!supabase) return;
    const { data, error } = await supabase.storage.from('customer-documents').createSignedUrl(doc.storage_path, 300);
    if (error || !data) {
      toast({ title: 'Download failed', description: error?.message || 'Could not generate a secure link.', variant: 'destructive' });
      return;
    }
    window.open(data.signedUrl, '_blank');
  }

  async function setStatus(doc: Doc, verification_status: string) {
    if (!supabase) return;
    const { error } = await supabase.from('customer_documents').update({ verification_status }).eq('id', doc.id);
    if (error) toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    else onReload();
  }

  async function removeDoc(doc: Doc) {
    if (!supabase) return;
    const { error: stErr } = await supabase.storage.from('customer-documents').remove([doc.storage_path]);
    if (stErr) {
      toast({ title: 'Delete failed', description: stErr.message, variant: 'destructive' });
      return;
    }
    const { error: dbErr } = await supabase.from('customer_documents').delete().eq('id', doc.id);
    if (dbErr) {
      toast({ title: 'Metadata delete failed', description: dbErr.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Document deleted', description: 'Removed from private storage and customer records.' });
    onReload();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" /> Documents</CardTitle>
        <CardDescription>Files are stored in a private bucket — downloads use short-lived secure links only. Delete anytime to honor retention preferences.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{DOC_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex-1">
            <Label>File</Label>
            <Input type="file" onChange={e => setFile(e.target.files?.[0] || null)} />
          </div>
          <Button disabled={!file || busy} onClick={() => { if (file) { onUpload(file, category); setFile(null); } }} className="bg-primary text-white hover:bg-primary/90">
            <Upload className="mr-2 h-4 w-4" /> Upload
          </Button>
        </div>

        {docs.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No documents uploaded yet.</p>
        ) : (
          <div className="space-y-2">
            {docs.map(d => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div>
                  <div className="font-medium">{d.file_name}</div>
                  <div className="text-xs text-muted-foreground">{d.category} · uploaded {new Date(d.created_at).toLocaleDateString('en-IN')} by {d.uploaded_by || 'admin'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={d.verification_status} onValueChange={v => setStatus(d, v)}>
                    <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{['Pending', 'Uploaded', 'Under Verification', 'Verified', 'Rejected', 'Expired'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button size="sm" variant="outline" onClick={() => download(d)}>Download</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => removeDoc(d)}
                    aria-label={`Delete ${d.file_name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ApplicationsTab({ applications, busy, onAdd }: { applications: Application[]; busy: boolean; onAdd: (p: Record<string, unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ bank_name: '', product_name: '', applied_amount: '', interest_rate: '', notes: '' });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">Loan Applications</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm"><Plus className="mr-2 h-4 w-4" /> Add Application</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Loan Application</DialogTitle><DialogDescription>Record an application submitted to a bank.</DialogDescription></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Bank / NBFC *</Label><Input value={form.bank_name} onChange={e => setForm(f => ({ ...f, bank_name: e.target.value }))} /></div>
              <div><Label>Product</Label><Select value={form.product_name || undefined} onValueChange={v => setForm(f => ({ ...f, product_name: v }))}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{PRODUCT_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Applied Amount (₹)</Label><Input type="number" value={form.applied_amount} onChange={e => setForm(f => ({ ...f, applied_amount: e.target.value }))} /></div>
              <div><Label>Interest Rate (%)</Label><Input type="number" value={form.interest_rate} onChange={e => setForm(f => ({ ...f, interest_rate: e.target.value }))} /></div>
            </div>
            <Button className="mt-2 w-full bg-primary text-white hover:bg-primary/90" disabled={busy || !form.bank_name}
              onClick={() => {
                onAdd({
                  bank_name: form.bank_name,
                  product_name: form.product_name || null,
                  applied_amount: form.applied_amount ? Number(form.applied_amount) : null,
                  interest_rate: form.interest_rate ? Number(form.interest_rate) : null,
                  application_status: 'Application Submitted',
                });
                setOpen(false);
              }}>
              Create Application
            </Button>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {applications.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No applications yet. Convert an eligible lead into an application.</p>
        ) : (
          <div className="space-y-2">
            {applications.map(a => (
              <div key={a.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{a.bank_name}{a.product_name ? ` · ${a.product_name}` : ''}</span>
                  <Badge className={a.application_status === 'Sanctioned' || a.application_status === 'Disbursed' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100' : a.application_status === 'Rejected' ? 'bg-red-100 text-red-700 hover:bg-red-100' : 'bg-amber-100 text-amber-800 hover:bg-amber-100'}>
                    {a.application_status}
                  </Badge>
                </div>
                <div className="mt-1 text-muted-foreground">
                  Applied: {a.applied_amount ? '₹' + Number(a.applied_amount).toLocaleString('en-IN') : '—'}
                  {a.approved_amount ? ` · Approved: ₹${Number(a.approved_amount).toLocaleString('en-IN')}` : ''}
                  {a.interest_rate ? ` · @ ${a.interest_rate}%` : ''}
                </div>
                {a.rejection_reason ? <div className="mt-1 text-xs text-red-600">Rejection reason: {a.rejection_reason}</div> : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
