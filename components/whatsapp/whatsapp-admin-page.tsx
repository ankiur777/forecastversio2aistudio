'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Loader2, MessageSquare, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type WaSettings = {
  migration_ready: boolean;
  source: 'env' | 'database' | 'none';
  configured: boolean;
  is_enabled: boolean;
  business_phone_number: string;
  phone_number_id: string;
  waba_id: string;
  has_access_token: boolean;
  has_webhook_verify_token: boolean;
  has_app_secret: boolean;
  webhook_url: string;
  last_tested_at: string | null;
  last_status: string;
};

type WaTemplate = {
  id: string;
  template_key: string;
  name: string;
  category: string;
  meta_template_name: string | null;
  approval_status: string;
  body_text: string;
  allow_edit: boolean;
  is_active: boolean;
};

type WaRule = {
  id: string;
  trigger_event: string;
  name: string;
  template_key: string | null;
  is_enabled: boolean;
};

export function WhatsAppAdminView() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [settings, setSettings] = useState<WaSettings | null>(null);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [rules, setRules] = useState<WaRule[]>([]);

  const [phone, setPhone] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [enabled, setEnabled] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, tRes] = await Promise.all([
        apiFetch('/api/whatsapp/settings', { cache: 'no-store' }),
        apiFetch('/api/whatsapp/templates', { cache: 'no-store' }),
      ]);
      if (sRes.ok) {
        const sd = (await sRes.json()) as WaSettings;
        setSettings(sd);
        setPhone(sd.business_phone_number || '');
        setPhoneNumberId(sd.phone_number_id || '');
        setWabaId(sd.waba_id || '');
        setEnabled(Boolean(sd.is_enabled));
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTemplates(td.templates || []);
        setRules(td.rules || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/whatsapp/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          business_phone_number: phone,
          phone_number_id: phoneNumberId,
          waba_id: wabaId,
          access_token: accessToken || undefined,
          webhook_verify_token: verifyToken || undefined,
          app_secret: appSecret || undefined,
          is_enabled: enabled,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: 'Save failed', description: data?.error || 'Could not save settings.', variant: 'destructive' });
        return;
      }
      setAccessToken('');
      setVerifyToken('');
      setAppSecret('');
      toast({ title: 'WhatsApp settings saved securely' });
      load();
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    try {
      const res = await apiFetch('/api/whatsapp/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        toast({ title: 'Connection failed', description: data?.error || 'Verify credentials.', variant: 'destructive' });
      } else {
        toast({ title: 'Connected to Meta Cloud API', description: data.status });
      }
      load();
    } finally {
      setTesting(false);
    }
  }

  async function updateTemplate(id: string, patch: Partial<WaTemplate>) {
    const res = await apiFetch('/api/whatsapp/templates', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      toast({ title: 'Template updated' });
      load();
    }
  }

  async function updateRule(id: string, patch: Partial<WaRule>) {
    const res = await apiFetch('/api/whatsapp/templates', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: 'rules', id, ...patch }),
    });
    if (res.ok) {
      toast({ title: 'Automation rule updated' });
      load();
    }
  }

  if (loading) {
    return <div className="py-20 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <MessageSquare className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" /> WhatsApp Automation
          </h1>
          <p className="text-sm text-muted-foreground">Official WhatsApp Business Platform / Cloud API configuration, templates, and rules.</p>
        </div>
        <Badge variant={settings?.configured ? 'default' : 'secondary'}>
          {settings?.last_status || 'Not Configured'}
        </Badge>
      </div>

      {settings && !settings.migration_ready ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-3 text-xs text-amber-800">
            Run <code>supabase/migrations/20261224000000_calls_whatsapp_commissions.sql</code> in Supabase SQL Editor to enable encrypted WhatsApp settings, templates, rules, and message logs.
          </CardContent>
        </Card>
      ) : null}

      <Tabs defaultValue="settings" className="space-y-4">
        <TabsList>
          <TabsTrigger value="settings">API Settings &amp; Webhook</TabsTrigger>
          <TabsTrigger value="templates">Message Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="rules">Automation Rules ({rules.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="settings">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" /> Meta Cloud API Credentials
              </CardTitle>
              <CardDescription>
                Credentials are encrypted at rest on the backend (AES-256-GCM) and never returned to the browser. Source: <strong>{settings?.source || 'none'}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveSettings} className="space-y-4">
                <div className="flex items-center gap-3 rounded-md border p-3">
                  <Switch checked={enabled} onCheckedChange={setEnabled} id="wa-enabled" />
                  <Label htmlFor="wa-enabled" className="cursor-pointer">Enable WhatsApp Cloud API integration</Label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>WhatsApp Business Phone Number</Label>
                    <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 9XXXXXXXXX" />
                  </div>
                  <div>
                    <Label>Phone Number ID</Label>
                    <Input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} placeholder="Meta Phone Number ID" />
                  </div>
                  <div>
                    <Label>WhatsApp Business Account ID (WABA ID)</Label>
                    <Input value={wabaId} onChange={(e) => setWabaId(e.target.value)} placeholder="Meta WABA ID" />
                  </div>
                  <div>
                    <Label>Access Token {settings?.has_access_token ? '(Configured — leave blank to keep)' : ''}</Label>
                    <Input type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Permanent system user token" />
                  </div>
                  <div>
                    <Label>Webhook Verify Token {settings?.has_webhook_verify_token ? '(Configured)' : ''}</Label>
                    <Input type="password" value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)} placeholder="Custom verify string" />
                  </div>
                  <div>
                    <Label>Meta App Secret {settings?.has_app_secret ? '(Configured)' : ''}</Label>
                    <Input type="password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} placeholder="For HMAC webhook signature verification" />
                  </div>
                </div>

                <div className="rounded-md border bg-muted/30 p-3 text-xs">
                  <div className="font-medium text-foreground">Webhook Callback URL (paste into Meta App Dashboard)</div>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-background px-2 py-1">{settings?.webhook_url}</code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(settings?.webhook_url || '');
                        toast({ title: 'Webhook URL copied' });
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Save Securely
                  </Button>
                  <Button type="button" variant="outline" disabled={testing} onClick={testConnection}>
                    {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                    Test Connection
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates" className="space-y-3">
          {templates.map((t) => (
            <Card key={t.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">{t.name}</CardTitle>
                    <CardDescription className="font-mono text-[11px]">{t.template_key} · Supports {'{{customer_name}} {{loan_type}} {{loan_amount}} {{employee_name}} {{application_status}}'}</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select value={t.approval_status} onValueChange={(v) => updateTemplate(t.id, { approval_status: v })}>
                      <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DRAFT">DRAFT</SelectItem>
                        <SelectItem value="PENDING">PENDING</SelectItem>
                        <SelectItem value="APPROVED">APPROVED</SelectItem>
                        <SelectItem value="REJECTED">REJECTED</SelectItem>
                      </SelectContent>
                    </Select>
                    <Switch checked={t.is_active} onCheckedChange={(v) => updateTemplate(t.id, { is_active: v })} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label className="text-xs">Meta Template Name (optional)</Label>
                    <Input
                      className="h-8 text-xs"
                      defaultValue={t.meta_template_name || ''}
                      placeholder="exact_name_in_meta"
                      onBlur={(e) => {
                        if (e.target.value !== (t.meta_template_name || '')) {
                          updateTemplate(t.id, { meta_template_name: e.target.value || null });
                        }
                      }}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Body Text</Label>
                  <Textarea
                    rows={2}
                    className="text-xs"
                    defaultValue={t.body_text}
                    onBlur={(e) => {
                      if (e.target.value.trim() && e.target.value !== t.body_text) {
                        updateTemplate(t.id, { body_text: e.target.value });
                      }
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="rules" className="space-y-3">
          {rules.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div>
                  <div className="font-medium text-sm">{r.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">Event: {r.trigger_event}</div>
                </div>
                <div className="flex items-center gap-3">
                  <Select value={r.template_key || ''} onValueChange={(v) => updateRule(r.id, { template_key: v })}>
                    <SelectTrigger className="h-8 w-52 text-xs"><SelectValue placeholder="Choose template" /></SelectTrigger>
                    <SelectContent>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.template_key}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Switch checked={r.is_enabled} onCheckedChange={(v) => updateRule(r.id, { is_enabled: v })} />
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
