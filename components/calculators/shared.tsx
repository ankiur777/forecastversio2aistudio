'use client';

import { useState } from 'react';
import { CalendarPlus, Save, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';

export type LeadLite = { id: string; customer_name: string; mobile: string };

export function NumField({
  label, value, onChange, suffix, min = 0,
}: {
  label: string;
  value: number | '';
  onChange: (v: number | '') => void;
  suffix?: string;
  min?: number;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="relative">
        <Input
          type="number"
          min={min}
          value={value}
          onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          className="pr-12"
        />
        {suffix ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>
        ) : null}
      </div>
    </div>
  );
}

export function ResultTile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'green' | 'red' | 'amber' }) {
  const toneClass =
    tone === 'green' ? 'text-[#16875D] dark:text-[#2DBF91]' : tone === 'red' ? 'text-red-600' : tone === 'amber' ? 'text-amber-600' : 'text-foreground';
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 text-lg font-bold ${toneClass}`}>{value}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function useLeadOptions() {
  const [leads, setLeads] = useState<LeadLite[]>([]);
  const [open, setOpen] = useState(false);
  function loadLeads() {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase
      .from('leads')
      .select('id, customer_name, mobile')
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => setLeads((data || []) as LeadLite[]));
  }
  return { leads, open, setOpen, loadLeads };
}

/** Shared action bar: save result to a customer, schedule follow-up, find banks. */
export function CalcActions({
  calculatorType,
  inputs,
  results,
  onFindBanks,
}: {
  calculatorType: string;
  inputs: Record<string, unknown>;
  results: Record<string, unknown>;
  onFindBanks?: () => void;
}) {
  const { toast } = useToast();
  const { leads, open, setOpen, loadLeads } = useLeadOptions();
  const [leadId, setLeadId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingFollowup, setSavingFollowup] = useState(false);

  const [followupLead, setFollowupLead] = useState('');
  const [followupDate, setFollowupDate] = useState('');
  const [followupType, setFollowupType] = useState('Call');
  const [followupDesc, setFollowupDesc] = useState('');

  async function saveResult() {
    if (!leadId) return;
    setSaving(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const { error } = await supabase.from('calculator_history').insert({
        lead_id: leadId,
        calculator_type: calculatorType,
        inputs,
        results,
        notes: notes || null,
      });
      if (error) throw new Error(error.message);
      toast({ title: 'Calculation saved', description: 'Saved to the customer profile.' });
      setLeadId('');
      setNotes('');
    } catch (e) {
      toast({
        title: 'Save failed',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveFollowup() {
    if (!followupLead || !followupDate) return;
    setSavingFollowup(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const { error } = await supabase.from('follow_up_reminders').insert({
        lead_id: followupLead,
        due_date: followupDate,
        follow_up_type: followupType,
        description: followupDesc || `${calculatorType} result follow-up`,
      });
      if (error) throw new Error(error.message);
      toast({ title: 'Follow-up scheduled', description: `Reminder set for ${followupDate}.` });
      setFollowupLead('');
      setFollowupDate('');
      setFollowupDesc('');
    } catch (e) {
      toast({
        title: 'Could not schedule',
        description: e instanceof Error ? e.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setSavingFollowup(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-4">
      <Dialog open={open} onOpenChange={o => { setOpen(o); if (o) loadLeads(); }}>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline"><Save className="mr-2 h-4 w-4" /> Save to Customer</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save calculation to customer</DialogTitle>
            <DialogDescription>Store the inputs and results on a customer profile.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Customer / Lead</Label>
              <Select value={leadId || undefined} onValueChange={setLeadId}>
                <SelectTrigger><SelectValue placeholder="Select lead" /></SelectTrigger>
                <SelectContent>
                  {leads.map(l => (
                    <SelectItem key={l.id} value={l.id}>{l.customer_name} · {l.mobile}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="calc-notes">Notes (optional)</Label>
              <Textarea id="calc-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
            </div>
            <Button onClick={saveResult} disabled={!leadId || saving} className="w-full bg-primary text-white hover:bg-primary/90">
              {saving ? 'Saving...' : 'Save Calculation'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline" onClick={() => loadLeads()}>
            <CalendarPlus className="mr-2 h-4 w-4" /> Schedule Follow-up
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule follow-up from calculator</DialogTitle>
            <DialogDescription>Create a reminder linked to a customer.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Customer / Lead</Label>
              <Select value={followupLead || undefined} onValueChange={setFollowupLead}>
                <SelectTrigger><SelectValue placeholder="Select lead" /></SelectTrigger>
                <SelectContent>
                  {leads.map(l => (
                    <SelectItem key={l.id} value={l.id}>{l.customer_name} · {l.mobile}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="fu-date">Date</Label>
                <Input id="fu-date" type="date" value={followupDate} onChange={e => setFollowupDate(e.target.value)} />
              </div>
              <div>
                <Label>Type</Label>
                <Select value={followupType} onValueChange={setFollowupType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['Call', 'Meeting', 'WhatsApp', 'Email', 'Site Visit', 'Other'].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="fu-desc">Description</Label>
              <Textarea id="fu-desc" value={followupDesc} onChange={e => setFollowupDesc(e.target.value)} rows={2} placeholder={`${calculatorType} discussion`} />
            </div>
            <Button onClick={saveFollowup} disabled={!followupLead || !followupDate || savingFollowup} className="w-full bg-[#16875D] text-white hover:bg-[#0B3D2E]">
              {savingFollowup ? 'Scheduling...' : 'Schedule Follow-up'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {onFindBanks ? (
        <Button size="sm" className="bg-primary text-white hover:bg-primary/90" onClick={onFindBanks}>
          <Search className="mr-2 h-4 w-4" /> Find Suitable Banks
        </Button>
      ) : null}
    </div>
  );
}

export function CalcCard({
  title, description, inputs, results, actions, wide,
}: {
  title: string;
  description: string;
  inputs: React.ReactNode;
  results?: React.ReactNode;
  actions?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`grid gap-4 ${results ? 'lg:grid-cols-2' : ''}`}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="text-xs text-muted-foreground">{description}</p>
        </CardHeader>
        <CardContent className="space-y-4">{inputs}</CardContent>
      </Card>
      {results ? (
        <Card className={wide ? 'lg:col-span-1' : ''}>
          <CardHeader>
            <CardTitle className="text-base">Results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {results}
            {actions}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function escapePrintHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printSection(title: string, lines: string[]) {
  const win = window.open('', '_blank', 'width=800,height=600');
  if (!win) return;
  const safeTitle = escapePrintHtml(title);
  const safeLines = lines.map((l) => `<li>${escapePrintHtml(l)}</li>`).join('');
  win.document.write(`
    <html><head><title>${safeTitle}</title><style>
      body { font-family: system-ui, sans-serif; padding: 32px; color: #0f172a; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      .brand { color: #0B3D2E; font-weight: 700; }
      .date { color: #64748b; font-size: 12px; margin-bottom: 20px; }
      li { font-size: 14px; margin: 6px 0; }
    </style></head><body>
    <div class="brand">VITTVEDA</div>
    <h1>${safeTitle}</h1>
    <div class="date">Generated on ${escapePrintHtml(new Date().toLocaleString('en-IN'))}</div>
    <ul>${safeLines}</ul>
    <p style="font-size:11px;color:#64748b;margin-top:24px">Calculations are indicative estimates using standard formulas. Final terms are decided by the lender.</p>
    </body></html>`);
  win.document.close();
  win.focus();
  win.print();
  win.close();
}
