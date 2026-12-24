'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCheck, Loader2, MessageSquare, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type WaTemplate = {
  id: string;
  template_key: string;
  name: string;
  body_text: string;
  approval_status: string;
  meta_template_name: string | null;
  allow_edit: boolean;
  is_active: boolean;
};

type WaMessage = {
  id: string;
  direction: 'incoming' | 'outgoing';
  employee_name: string | null;
  template_key: string | null;
  body: string;
  status: string;
  failure_reason: string | null;
  created_at: string;
};

const QUICK_ACTIONS: Array<{ label: string; templateKey: string; aiScenario: string }> = [
  { label: 'Send Follow-up', templateKey: 'followup_reminder', aiScenario: 'general_followup' },
  { label: 'Document Reminder', templateKey: 'document_pending_reminder', aiScenario: 'document_reminder' },
  { label: 'Application Update', templateKey: 'application_status_update', aiScenario: 'application_update' },
  { label: 'Sanction Update', templateKey: 'loan_sanctioned', aiScenario: 'sanction_update' },
  { label: 'Disbursement Update', templateKey: 'loan_disbursed', aiScenario: 'disbursement_communication' },
];

export function WhatsAppPanel({
  lead,
}: {
  lead: { id: string; customer_name: string; mobile: string; loan_category: string; required_loan_amount?: number; status?: string };
}) {
  const { user, apiFetch } = useAuth();
  const { toast } = useToast();
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [messages, setMessages] = useState<WaMessage[]>([]);
  const [optIn, setOptIn] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>('custom');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, msgRes] = await Promise.all([
        apiFetch('/api/whatsapp/templates', { cache: 'no-store' }),
        apiFetch(`/api/whatsapp/messages?lead_id=${encodeURIComponent(lead.id)}`, { cache: 'no-store' }),
      ]);
      if (tplRes.ok) {
        const td = await tplRes.json();
        setTemplates((td.templates || []).filter((t: WaTemplate) => t.is_active));
        if (td.migration_pending) setMigrationPending(true);
      }
      if (msgRes.ok) {
        const md = await msgRes.json();
        setMessages(md.messages || []);
        setOptIn(md.opt_in !== false);
        if (md.migration_pending) setMigrationPending(true);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, lead.id]);

  useEffect(() => {
    load();
  }, [load]);

  function applyTemplate(templateKey: string) {
    setSelectedKey(templateKey);
    if (templateKey === 'custom') return;
    const tpl = templates.find((t) => t.template_key === templateKey);
    if (!tpl) return;
    const rendered = tpl.body_text
      .replace(/\{\{customer_name\}\}/g, lead.customer_name)
      .replace(/\{\{loan_type\}\}/g, lead.loan_category)
      .replace(
        /\{\{loan_amount\}\}/g,
        lead.required_loan_amount ? `Rs. ${Number(lead.required_loan_amount).toLocaleString('en-IN')}` : 'your requested amount'
      )
      .replace(/\{\{employee_name\}\}/g, user?.name || 'Vidhata Finance')
      .replace(/\{\{application_status\}\}/g, lead.status || 'In Progress');
    setDraft(rendered);
  }

  async function draftWithAi(scenario = 'general_followup') {
    setDraftingAi(true);
    try {
      const res = await apiFetch('/api/ai/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'followup',
          lead_id: lead.id,
          channel: 'whatsapp',
          scenario,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'AI draft failed', description: data?.error || 'Try again.', variant: 'destructive' });
        return;
      }
      setDraft(data.message || '');
      toast({ title: 'AI draft ready', description: 'Please review and edit before sending.' });
    } finally {
      setDraftingAi(false);
    }
  }

  async function handleSend() {
    if (!draft.trim()) {
      toast({ title: 'Message empty', description: 'Enter or select a message to send.', variant: 'destructive' });
      return;
    }
    setSending(true);
    try {
      const tpl = templates.find((t) => t.template_key === selectedKey);
      const idempotencyKey = `${lead.id}_${Date.now()}`;
      const res = await apiFetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: lead.id,
          template_key: selectedKey !== 'custom' ? selectedKey : null,
          message_text: draft.trim(),
          idempotency_key: idempotencyKey,
          use_meta_template: Boolean(tpl?.meta_template_name && tpl.approval_status === 'APPROVED'),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Message not sent', description: data?.error || 'Check WhatsApp Cloud API settings.', variant: 'destructive' });
        load();
        return;
      }
      toast({ title: 'WhatsApp message sent' });
      setDraft('');
      load();
    } finally {
      setSending(false);
    }
  }

  async function toggleOptIn() {
    const res = await apiFetch('/api/whatsapp/messages', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead_id: lead.id, whatsapp_opt_in: !optIn }),
    });
    if (res.ok) {
      setOptIn(!optIn);
      toast({ title: !optIn ? 'Customer opted in to WhatsApp' : 'Customer opted out of WhatsApp' });
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> WhatsApp Business Conversation
          </CardTitle>
          <CardDescription>Official WhatsApp Cloud API messaging for {lead.customer_name} ({lead.mobile}).</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={toggleOptIn}>
          {optIn ? 'Opted In (Click to Opt Out)' : 'Opted Out (Click to Re-enable)'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {migrationPending ? (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Database tables for WhatsApp Automation are pending migration. Run the latest SQL migration in Supabase to enable live history and sending.
          </div>
        ) : null}

        {!optIn ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            This customer has opted out of WhatsApp communication. Automated and manual WhatsApp sends are blocked.
          </div>
        ) : null}

        <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border bg-muted/20 p-3">
          {loading ? (
            <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : messages.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">No WhatsApp messages exchanged yet.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-lg border p-2.5 text-xs ${
                  m.direction === 'outgoing'
                    ? 'ml-auto border-emerald-200 bg-emerald-50 text-foreground'
                    : 'mr-auto border-border bg-card text-foreground'
                }`}
              >
                <div className="whitespace-pre-wrap">{m.body}</div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-muted-foreground">
                  <span>{m.employee_name || (m.direction === 'incoming' ? 'Customer' : 'Staff')} · {new Date(m.created_at).toLocaleString('en-IN')}</span>
                  <span className="inline-flex items-center gap-1 font-medium capitalize">
                    {m.status === 'read' || m.status === 'delivered' ? <CheckCheck className="h-3 w-3 text-[#16875D] dark:text-[#2DBF91]" /> : null}
                    {m.status}
                  </span>
                </div>
                {m.failure_reason ? <div className="mt-1 text-[10px] text-red-600">{m.failure_reason}</div> : null}
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_ACTIONS.map((qa) => (
            <Button key={qa.templateKey} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => applyTemplate(qa.templateKey)}>
              {qa.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Template</Label>
            <Select value={selectedKey} onValueChange={applyTemplate}>
              <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">Custom / Free-form Message</SelectItem>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.template_key}>
                    {t.name} ({t.approval_status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={draftingAi}
              onClick={() => {
                const match = QUICK_ACTIONS.find((q) => q.templateKey === selectedKey);
                draftWithAi(match?.aiScenario || 'general_followup');
              }}
            >
              {draftingAi ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
              Draft with AI
            </Button>
          </div>
        </div>

        <div>
          <Label htmlFor="wa-draft" className="text-xs">Message Preview (review before sending)</Label>
          <Textarea
            id="wa-draft"
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Select a template, draft with AI, or type a message to send after review..."
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">Messages are only sent after your approval.</span>
          <Button onClick={handleSend} disabled={sending || !optIn || !draft.trim()} className="bg-[#16875D] text-white hover:bg-[#0B3D2E]">
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Send WhatsApp
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
