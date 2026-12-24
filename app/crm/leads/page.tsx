'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpDown, Download, Loader2, PhoneCall, Plus, Search, Sparkles, Upload, UserPlus, Users,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { PRODUCT_OPTIONS } from '@/lib/products';
import { AiSearchBar } from '@/components/ai/ai-search-bar';
import { LogCallDialog } from '@/components/calls/log-call-dialog';
import { LeadCaptureOverview } from '@/components/lead-capture/lead-capture-overview';

const LEAD_STATUSES = [
  'New Lead', 'Contact Pending', 'Contacted', 'Interested', 'Documents Pending',
  'Documents Received', 'Eligibility Checked', 'Bank Recommended', 'Application Submitted',
  'Login Completed', 'Under Bank Processing', 'Query Raised', 'Sanctioned',
  'Disbursement Pending', 'Disbursed', 'Rejected', 'Not Interested', 'Follow-up Required',
];

const LEAD_SOURCES = [
  'Website', 'Facebook Ads', 'Instagram Ads', 'Google Ads', 'WhatsApp', 'Referral',
  'Telecalling', 'Field Sales', 'Existing Customer', 'Partner Reference', 'Other',
];

const PRIORITIES = ['Hot', 'Warm', 'Cold', 'Urgent'];
const EMPLOYMENT = ['Salaried', 'Self-Employed Professional', 'Business Owner', 'Government Employee', 'Private Employee', 'Pensioner'];

type Lead = {
  id: string;
  customer_name: string;
  mobile: string;
  alternate_mobile: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  lead_source: string;
  loan_category: string;
  required_loan_amount: number;
  employment_type: string | null;
  monthly_income: number | null;
  cibil_score: number | null;
  assigned_to: string | null;
  priority: string;
  status: string;
  next_follow_up_date: string | null;
  is_archived: boolean;
  created_at: string;
};

type TeamMember = { id: string; name: string; role: string };
type ExistingLead = Pick<Lead, 'id' | 'customer_name' | 'mobile' | 'status' | 'assigned_to'>;

const emptyForm = {
  customer_name: '', mobile: '', alternate_mobile: '', email: '', city: '', state: '', pincode: '',
  lead_source: 'Website', loan_category: 'Personal Loan', required_loan_amount: '',
  employment_type: 'Salaried', monthly_income: '', cibil_score: '', assigned_to: '',
  priority: 'Warm', status: 'New Lead', next_follow_up_date: '',
};

export default function LeadsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isEmployee = Boolean(user && user.role !== 'Super Admin');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [assignedFilter, setAssignedFilter] = useState('All');
  const [sortField, setSortField] = useState<'created_at' | 'customer_name' | 'required_loan_amount' | 'priority'>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState<ExistingLead[]>([]);
  const [checkedDuplicate, setCheckedDuplicate] = useState(false);

  const [bulkIds, setBulkIds] = useState<Set<string>>(new Set());
  const [bulkAssignTo, setBulkAssignTo] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showAiSearch, setShowAiSearch] = useState(false);
  const [callLead, setCallLead] = useState<Lead | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      setError('Database not configured.');
      setLoading(false);
      return;
    }
    let leadQuery = supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(500);
    if (isEmployee && user?.team_member_id) {
      leadQuery = leadQuery.eq('assigned_to', user.team_member_id);
    }
    const [leadsRes, teamRes] = await Promise.all([
      leadQuery,
      supabase.from('team_members').select('id, name, role').eq('is_active', true).order('name'),
    ]);
    if (leadsRes.error) setError(leadsRes.error.message);
    else {
      setLeads((leadsRes.data || []) as Lead[]);
      setError(null);
    }
    if (!teamRes.error && (teamRes.data || []).length > 0) setTeam(teamRes.data as TeamMember[]);
    setLoading(false);
  }, [isEmployee, user?.team_member_id]);

  useEffect(() => {
    load();
  }, [load]);

  const teamById = useMemo(() => new Map(team.map(t => [t.id, t.name])), [team]);

  const filtered = useMemo(() => {
    const priorityRank: Record<string, number> = { Urgent: 0, Hot: 1, Warm: 2, Cold: 3 };
    let out = leads.filter(l => !l.is_archived);
    if (search.trim()) {
      const q = search.toLowerCase();
      out = out.filter(l =>
        l.customer_name.toLowerCase().includes(q) ||
        l.mobile.includes(q) ||
        (l.email || '').toLowerCase().includes(q) ||
        (l.city || '').toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'All') out = out.filter(l => l.status === statusFilter);
    if (priorityFilter !== 'All') out = out.filter(l => l.priority === priorityFilter);
    if (assignedFilter !== 'All') {
      out = assignedFilter === 'Unassigned'
        ? out.filter(l => !l.assigned_to)
        : out.filter(l => l.assigned_to === assignedFilter);
    }
    out.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'priority') cmp = (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
      else if (sortField === 'required_loan_amount') cmp = Number(a.required_loan_amount) - Number(b.required_loan_amount);
      else if (sortField === 'customer_name') cmp = a.customer_name.localeCompare(b.customer_name);
      else cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return out;
  }, [leads, search, statusFilter, priorityFilter, assignedFilter, sortField, sortDir]);

  function toggleSort(field: typeof sortField) {
    if (sortField === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('desc');
    }
  }

  async function checkDuplicates(mobile: string, alt: string, email: string, excludeId?: string) {
    const supabase = getSupabase();
    if (!supabase) return [];
    const orParts: string[] = [];
    if (mobile) orParts.push(`mobile.eq.${mobile}`);
    if (alt) orParts.push(`alternate_mobile.eq.${alt},mobile.eq.${alt}`);
    if (email) orParts.push(`email.eq.${email}`);
    if (orParts.length === 0) return [];
    let query = supabase.from('leads').select('id, customer_name, mobile, status, assigned_to').or(orParts.join(','));
    if (excludeId) query = query.neq('id', excludeId);
    const { data } = await query.limit(5);
    return (data || []) as ExistingLead[];
  }

  async function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, assigned_to: isEmployee && user?.team_member_id ? user.team_member_id : '' });
    setDuplicates([]);
    setCheckedDuplicate(false);
    setDialogOpen(true);
  }

  function openEdit(lead: Lead) {
    setEditingId(lead.id);
    setForm({
      customer_name: lead.customer_name,
      mobile: lead.mobile,
      alternate_mobile: lead.alternate_mobile || '',
      email: lead.email || '',
      city: lead.city || '',
      state: lead.state || '',
      pincode: lead.pincode || '',
      lead_source: lead.lead_source,
      loan_category: lead.loan_category,
      required_loan_amount: String(lead.required_loan_amount || ''),
      employment_type: lead.employment_type || 'Salaried',
      monthly_income: String(lead.monthly_income || ''),
      cibil_score: String(lead.cibil_score || ''),
      assigned_to: lead.assigned_to || '',
      priority: lead.priority,
      status: lead.status,
      next_follow_up_date: lead.next_follow_up_date || '',
    });
    setDuplicates([]);
    setCheckedDuplicate(true);
    setDialogOpen(true);
  }

  async function onFormMobileBlur() {
    const dups = await checkDuplicates(form.mobile, form.alternate_mobile, form.email, editingId || undefined);
    setDuplicates(dups);
    setCheckedDuplicate(true);
  }

  async function save() {
    if (!form.customer_name.trim() || !/^[6-9]\d{9}$/.test(form.mobile)) {
      toast({ title: 'Missing details', description: 'Customer name and a valid 10-digit mobile are required.', variant: 'destructive' });
      return;
    }
    if (!editingId && checkedDuplicate && duplicates.length > 0) {
      toast({
        title: 'Possible duplicate',
        description: 'A lead with this mobile/email already exists. Open the existing record instead of creating a duplicate.',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const payload = {
        customer_name: form.customer_name.trim(),
        mobile: form.mobile,
        alternate_mobile: form.alternate_mobile || null,
        email: form.email || null,
        city: form.city || null,
        state: form.state || null,
        pincode: form.pincode || null,
        lead_source: form.lead_source,
        loan_category: form.loan_category,
        required_loan_amount: Number(form.required_loan_amount) || 0,
        employment_type: form.employment_type,
        monthly_income: form.monthly_income ? Number(form.monthly_income) : null,
        cibil_score: form.cibil_score ? Number(form.cibil_score) : null,
        assigned_to: form.assigned_to || null,
        priority: form.priority,
        status: form.status,
        next_follow_up_date: form.next_follow_up_date || null,
        updated_at: new Date().toISOString(),
      };
      if (editingId) {
        const { data: oldRow } = await supabase.from('leads').select('status').eq('id', editingId).maybeSingle();
        const { error } = await supabase.from('leads').update(payload).eq('id', editingId);
        if (error) throw new Error(error.message);
        if (oldRow && oldRow.status !== form.status) {
          await supabase.from('lead_status_history').insert({
            lead_id: editingId, old_status: oldRow.status, new_status: form.status,
          });
          await supabase.from('crm_activity_logs').insert({
            lead_id: editingId, activity_type: 'Status Change',
            description: `Status changed from "${oldRow.status}" to "${form.status}"`,
          });
        }
        toast({ title: 'Lead updated' });
      } else {
        const { data, error } = await supabase.from('leads').insert(payload).select('id').maybeSingle();
        if (error) throw new Error(error.message);
        if (data) {
          await supabase.from('crm_activity_logs').insert({
            lead_id: data.id, activity_type: 'Lead Created',
            description: `Lead created from source "${form.lead_source}"`,
          });
        }
        toast({ title: 'Lead created' });
      }
      setDialogOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Save failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function archive(lead: Lead) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from('leads').update({ is_archived: true }).eq('id', lead.id);
    if (error) toast({ title: 'Archive failed', description: error.message, variant: 'destructive' });
    else {
      toast({ title: 'Lead archived', description: `${lead.customer_name} was archived.` });
      load();
    }
  }

  async function bulkAssign() {
    if (!bulkAssignTo || bulkIds.size === 0) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase
      .from('leads')
      .update({ assigned_to: bulkAssignTo, updated_at: new Date().toISOString() })
      .in('id', Array.from(bulkIds));
    if (error) toast({ title: 'Assignment failed', description: error.message, variant: 'destructive' });
    else {
      toast({ title: `${bulkIds.size} lead(s) assigned`, description: `Assigned to ${teamById.get(bulkAssignTo) || 'team member'}.` });
      setBulkIds(new Set());
      setBulkAssignTo('');
      load();
    }
  }

  function exportCsv() {
    const header = ['Customer Name', 'Mobile', 'Email', 'City', 'State', 'Source', 'Loan Category', 'Amount', 'Employment', 'Monthly Income', 'CIBIL', 'Assigned', 'Priority', 'Status', 'Next Follow-up', 'Created'];
    const lines = filtered.map(l => [
      l.customer_name, l.mobile, l.email || '', l.city || '', l.state || '', l.lead_source,
      l.loan_category, l.required_loan_amount, l.employment_type || '', l.monthly_income || '',
      l.cibil_score || '', teamById.get(l.assigned_to || '') || 'Unassigned', l.priority, l.status,
      l.next_follow_up_date || '', new Date(l.created_at).toLocaleDateString('en-IN'),
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `vidhata-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importCsv(file: File) {
    setImporting(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const text = await file.text();
      const lines = text.split('\n').filter(l => l.trim());
      if (lines.length < 2) throw new Error('CSV appears empty.');
      const parseLine = (line: string) =>
        line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.slice(0, -1).map(v => v.replace(/^"|"$/g, '').replace(/""/g, '"').trim()) || [];
      const header = parseLine(lines[0]).map(h => h.toLowerCase());
      const nameIdx = header.findIndex(h => h.includes('name'));
      const mobileIdx = header.findIndex(h => h.includes('mobile') || h.includes('phone'));
      if (nameIdx === -1 || mobileIdx === -1) throw new Error('CSV needs at least "name" and "mobile" columns.');
      const findIdx = (names: string[]) => header.findIndex(h => names.some(n => h.includes(n)));

      const sourceIdx = findIdx(['source']);
      const catIdx = findIdx(['category', 'loan']);
      const amountIdx = findIdx(['amount']);
      const cityIdx = findIdx(['city']);
      const emailIdx = findIdx(['email']);
      const incomeIdx = findIdx(['income']);
      const cibilIdx = findIdx(['cibil']);

      const rows = lines.slice(1);
      const uniqueByMobile = new Map<string, string[]>();
      for (const line of rows) {
        const cols = parseLine(line);
        const mobile = (cols[mobileIdx] || '').replace(/\D/g, '').slice(-10);
        if (!/^[6-9]\d{9}$/.test(mobile)) continue;
        uniqueByMobile.set(mobile, cols);
      }

      // Duplicate detection against existing DB records
      const mobiles = Array.from(uniqueByMobile.keys());
      const { data: existingMobiles } = await supabase.from('leads').select('mobile').in('mobile', mobiles);
      const existingSet = new Set((existingMobiles || []).map((r: { mobile: string }) => r.mobile));

      const toInsert = Array.from(uniqueByMobile.entries())
        .filter(([mobile]) => !existingSet.has(mobile))
        .map(([mobile, cols]) => ({
          customer_name: cols[nameIdx] || 'Unknown',
          mobile,
          email: emailIdx >= 0 ? cols[emailIdx] || null : null,
          city: cityIdx >= 0 ? cols[cityIdx] || null : null,
          lead_source: sourceIdx >= 0 && cols[sourceIdx] ? cols[sourceIdx] : 'Other',
          loan_category: catIdx >= 0 && cols[catIdx] ? cols[catIdx] : 'Personal Loan',
          required_loan_amount: amountIdx >= 0 ? Number(cols[amountIdx]?.replace(/\D/g, '')) || 0 : 0,
          monthly_income: incomeIdx >= 0 ? Number(cols[incomeIdx]?.replace(/\D/g, '')) || null : null,
          cibil_score: cibilIdx >= 0 ? Number(cols[cibilIdx]?.replace(/\D/g, '')) || null : null,
        }));

      let inserted = 0;
      if (toInsert.length > 0) {
        const { error } = await supabase.from('leads').insert(toInsert);
        if (error) throw new Error(error.message);
        inserted = toInsert.length;
      }
      toast({
        title: 'Import complete',
        description: `${inserted} lead(s) imported. ${uniqueByMobile.size - inserted} duplicate(s) skipped (matching mobile numbers).`,
      });
      setImportOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Import failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">All Leads</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} active leads</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowAiSearch(s => !s)}><Sparkles className="mr-2 h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> AI Search</Button>
          <Button asChild size="sm" variant="outline"><Link href="/ai-assistant?tab=leads">AI Prioritize</Link></Button>
          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}><Upload className="mr-2 h-4 w-4" /> Import CSV</Button>
          <Button size="sm" variant="outline" onClick={exportCsv}><Download className="mr-2 h-4 w-4" /> Export</Button>
          <Button size="sm" className="bg-primary text-white hover:bg-primary/90" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> New Lead
          </Button>
        </div>
      </div>

      <LeadCaptureOverview />

      {showAiSearch ? <AiSearchBar compact /> : null}

      {error ? <Card className="border-red-200 bg-red-50"><CardContent className="py-3 text-sm text-red-700">{error}</CardContent></Card> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search name, mobile, email, city..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Statuses</SelectItem>
            {LEAD_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-full sm:w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Priorities</SelectItem>
            {PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={assignedFilter} onValueChange={setAssignedFilter}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Assignees</SelectItem>
            <SelectItem value="Unassigned">Unassigned</SelectItem>
            {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {!isEmployee && bulkIds.size > 0 ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center gap-3 py-3">
            <span className="text-sm font-medium">{bulkIds.size} selected</span>
            <Select value={bulkAssignTo || undefined} onValueChange={setBulkAssignTo}>
              <SelectTrigger className="w-52"><SelectValue placeholder="Assign to..." /></SelectTrigger>
              <SelectContent>
                {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name} ({t.role})</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" onClick={bulkAssign} disabled={!bulkAssignTo} className="bg-primary text-white hover:bg-primary/90">
              <UserPlus className="mr-2 h-4 w-4" /> Assign
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setBulkIds(new Set())}>Clear</Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead><input type="checkbox" aria-label="Select all" className="h-4 w-4" checked={bulkIds.size === filtered.length && filtered.length > 0} onChange={e => setBulkIds(e.target.checked ? new Set(filtered.map(l => l.id)) : new Set())} /></TableHead>
              <TableHead><button className="flex items-center gap-1 font-medium" onClick={() => toggleSort('customer_name')}>Customer <ArrowUpDown className="h-3 w-3" /></button></TableHead>
              <TableHead>Loan</TableHead>
              <TableHead><button className="flex items-center gap-1 font-medium" onClick={() => toggleSort('required_loan_amount')}>Amount <ArrowUpDown className="h-3 w-3" /></button></TableHead>
              <TableHead>CIBIL</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead><button className="flex items-center gap-1 font-medium" onClick={() => toggleSort('priority')}>Priority <ArrowUpDown className="h-3 w-3" /></button></TableHead>
              <TableHead>Status</TableHead>
              <TableHead><button className="flex items-center gap-1 font-medium" onClick={() => toggleSort('created_at')}>Created <ArrowUpDown className="h-3 w-3" /></button></TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={10} className="py-10 text-center text-muted-foreground"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="py-10 text-center">
                  <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-sm text-muted-foreground">No leads match the filters. Create your first lead to get started.</p>
                </TableCell>
              </TableRow>
            ) : (
              filtered.map(l => (
                <TableRow key={l.id} className="hover:bg-accent/50/60">
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Select ${l.customer_name}`}
                      className="h-4 w-4"
                      checked={bulkIds.has(l.id)}
                      onChange={e => {
                        const next = new Set(bulkIds);
                        if (e.target.checked) next.add(l.id);
                        else next.delete(l.id);
                        setBulkIds(next);
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <Link href={`/crm/leads/${l.id}`} className="font-medium text-primary hover:underline">{l.customer_name}</Link>
                    <div className="text-xs text-muted-foreground">{l.mobile} · {l.city || '—'}</div>
                  </TableCell>
                  <TableCell className="text-sm">{l.loan_category}</TableCell>
                  <TableCell className="text-sm">₹{Number(l.required_loan_amount).toLocaleString('en-IN')}</TableCell>
                  <TableCell className="text-sm">{l.cibil_score ?? '—'}</TableCell>
                  <TableCell className="text-sm">{l.assigned_to ? teamById.get(l.assigned_to) || '—' : <span className="text-amber-600">Unassigned</span>}</TableCell>
                  <TableCell>
                    <Badge className={
                      l.priority === 'Hot' ? 'bg-red-100 text-red-700 hover:bg-red-100'
                      : l.priority === 'Urgent' ? 'bg-purple-100 text-purple-700 hover:bg-purple-100'
                      : l.priority === 'Warm' ? 'bg-amber-100 text-amber-700 hover:bg-amber-100'
                      : 'bg-muted text-slate-600 hover:bg-muted'
                    }>{l.priority}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{l.status}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{new Date(l.created_at).toLocaleDateString('en-IN')}</TableCell>
                  <TableCell>
                    <div className="flex gap-1.5">
                      <Button asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
                        <Link href={`/crm/leads/${l.id}`}>Open</Link>
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setCallLead(l)}>
                        <PhoneCall className="mr-1 h-3 w-3" /> Call
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openEdit(l)}>Edit</Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-red-600" onClick={() => archive(l)}>Archive</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Lead' : 'Create New Lead'}</DialogTitle>
            <DialogDescription>Duplicate detection runs on mobile, alternate mobile and email.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Customer Name *</Label>
              <Input value={form.customer_name} onChange={e => setForm(f => ({ ...f, customer_name: e.target.value }))} />
            </div>
            <div>
              <Label>Mobile *</Label>
              <Input value={form.mobile} maxLength={10} onChange={e => setForm(f => ({ ...f, mobile: e.target.value.replace(/\D/g, '') }))} onBlur={onFormMobileBlur} placeholder="10-digit mobile" />
            </div>
            <div>
              <Label>Alternate Mobile</Label>
              <Input value={form.alternate_mobile} maxLength={10} onChange={e => setForm(f => ({ ...f, alternate_mobile: e.target.value.replace(/\D/g, '') }))} onBlur={onFormMobileBlur} />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} onBlur={onFormMobileBlur} />
            </div>
            <div>
              <Label>City</Label>
              <Input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} />
            </div>
            <div>
              <Label>State</Label>
              <Input value={form.state} onChange={e => setForm(f => ({ ...f, state: e.target.value }))} />
            </div>
            <div>
              <Label>PIN Code</Label>
              <Input value={form.pincode} maxLength={6} onChange={e => setForm(f => ({ ...f, pincode: e.target.value.replace(/\D/g, '') }))} />
            </div>
            <div>
              <Label>Lead Source</Label>
              <Select value={form.lead_source} onValueChange={v => setForm(f => ({ ...f, lead_source: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{LEAD_SOURCES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Loan Category</Label>
              <Select value={form.loan_category} onValueChange={v => setForm(f => ({ ...f, loan_category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PRODUCT_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Required Loan Amount (₹)</Label>
              <Input type="number" value={form.required_loan_amount} onChange={e => setForm(f => ({ ...f, required_loan_amount: e.target.value }))} />
            </div>
            <div>
              <Label>Employment Type</Label>
              <Select value={form.employment_type} onValueChange={v => setForm(f => ({ ...f, employment_type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{EMPLOYMENT.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Monthly Income (₹)</Label>
              <Input type="number" value={form.monthly_income} onChange={e => setForm(f => ({ ...f, monthly_income: e.target.value }))} />
            </div>
            <div>
              <Label>CIBIL Score</Label>
              <Input type="number" value={form.cibil_score} onChange={e => setForm(f => ({ ...f, cibil_score: e.target.value }))} placeholder="If available" />
            </div>
            <div>
              <Label>Assigned Salesperson</Label>
              <Select value={form.assigned_to || undefined} onValueChange={v => setForm(f => ({ ...f, assigned_to: v }))}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name} ({t.role})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={v => setForm(f => ({ ...f, priority: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{LEAD_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Next Follow-up Date</Label>
              <Input type="date" value={form.next_follow_up_date} onChange={e => setForm(f => ({ ...f, next_follow_up_date: e.target.value }))} />
            </div>
          </div>

          {checkedDuplicate && !editingId && duplicates.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-sm font-semibold text-amber-900">Possible duplicate lead found</div>
              <ul className="mt-1 space-y-1 text-sm text-amber-800">
                {duplicates.map(d => (
                  <li key={d.id} className="flex items-center justify-between gap-2">
                    <span>{d.customer_name} · {d.mobile} · {d.status} · assigned to {teamById.get(d.assigned_to || '') || 'nobody'}</span>
                    <Link href={`/crm/leads/${d.id}`} className="font-medium underline">Open existing record</Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving} className="bg-primary text-white hover:bg-primary/90">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingId ? 'Save Changes' : 'Create Lead'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Leads from CSV</DialogTitle>
            <DialogDescription>
              Upload a CSV with headers including at least &quot;name&quot; and &quot;mobile&quot;.
              Optional: email, city, source, loan category, amount, income, cibil. Duplicates by
              mobile number are skipped automatically.
            </DialogDescription>
          </DialogHeader>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="block w-full rounded-md border border-input bg-background p-2 text-sm"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) importCsv(f);
            }}
          />
          {importing ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Importing...</p> : null}
        </DialogContent>
      </Dialog>

      {callLead ? (
        <LogCallDialog
          open={Boolean(callLead)}
          onOpenChange={(v) => { if (!v) setCallLead(null); }}
          lead={{ id: callLead.id, customer_name: callLead.customer_name, mobile: callLead.mobile, loan_category: callLead.loan_category }}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}
