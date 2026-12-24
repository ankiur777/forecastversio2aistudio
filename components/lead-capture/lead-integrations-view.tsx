'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';

type Integration = {
  id: string;
  provider: 'website' | 'meta' | 'google' | 'whatsapp' | 'landing_page' | 'partner';
  display_name: string;
  is_enabled: boolean;
  status: string;
  has_access_token: boolean;
  has_verify_token: boolean;
  has_app_secret: boolean;
  has_api_key: boolean;
  last_sync_at: string | null;
  last_lead_at: string | null;
  last_error: string | null;
  failed_events: number;
};

type Mapping = {
  id: string;
  provider: string;
  page_id: string | null;
  page_name: string | null;
  form_id: string;
  form_name: string | null;
  default_loan_category: string | null;
  is_enabled: boolean;
};

type Rule = {
  id: string;
  name: string;
  priority: number;
  strategy: string;
  match_city: string | null;
  match_loan_category: string | null;
  match_lead_source: string | null;
  team_member_ids: string[];
  team_name: string | null;
  create_followup_task: boolean;
  send_whatsapp_welcome: boolean;
  sla_uncontacted_hours: number;
  is_active: boolean;
};

type EventRow = {
  id: string;
  provider: string;
  external_lead_id: string | null;
  event_type: string;
  status: string;
  lead_id: string | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
};

const INSTRUCTIONS: Record<string, string> = {
  website: 'POST JSON lead submissions (with hidden honeypot field website_url) to this webhook URL from your enquiry forms.',
  landing_page: 'Pass utm_source, utm_medium, utm_campaign, and campaign_name from campaign landing pages to this URL.',
  meta: 'Configure in Meta App Dashboard > Webhooks > Page > leadgen using the Verify Token and App Secret below. Add a permanent System User Access Token to fetch lead fields.',
  google: 'Paste this webhook URL and key into Google Ads > Tools > Lead Form Extensions (Webhook integration).',
  whatsapp: 'Incoming enquiries from new WhatsApp numbers are captured automatically when enabled and official Cloud API webhook is configured.',
  partner: 'Partners send POST JSON requests with header x-api-key: <generated key>. Only the SHA-256 hash is stored.',
};

export function LeadIntegrationsView() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string; department?: string | null }>>([]);
  const [webhooks, setWebhooks] = useState<Record<string, string>>({});
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [metaPages, setMetaPages] = useState<Array<{ id: string; name: string; forms: Array<{ id: string; name: string; status: string }> }>>([]);
  const [testingMeta, setTestingMeta] = useState(false);

  // Per-provider credential inputs (write-only)
  const [metaToken, setMetaToken] = useState('');
  const [metaVerify, setMetaVerify] = useState('');
  const [metaSecret, setMetaSecret] = useState('');
  const [googleKey, setGoogleKey] = useState('');

  // Mapping form
  const [mapProvider, setMapProvider] = useState('meta');
  const [mapFormId, setMapFormId] = useState('');
  const [mapFormName, setMapFormName] = useState('');
  const [mapCategory, setMapCategory] = useState('Home Loan');

  // Rule form
  const [ruleName, setRuleName] = useState('');
  const [ruleStrategy, setRuleStrategy] = useState('round_robin');
  const [ruleCity, setRuleCity] = useState('');
  const [ruleCategory, setRuleCategory] = useState('');
  const [ruleSource, setRuleSource] = useState('');
  const [ruleEmployee, setRuleEmployee] = useState('');
  const [ruleTeam, setRuleTeam] = useState('');
  const [ruleWaWelcome, setRuleWaWelcome] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/lead-integrations', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setMigrationPending(Boolean(d.migration_pending));
        setIntegrations(d.integrations || []);
        setMappings(d.mappings || []);
        setRules(d.rules || []);
        setEvents(d.events || []);
        setMembers(d.members || []);
        setWebhooks(d.webhooks || {});
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveIntegration(provider: string, extra: Record<string, unknown>) {
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save_integration', provider, ...extra }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ title: 'Update failed', description: d?.error || 'Could not save.', variant: 'destructive' });
      return;
    }
    toast({ title: `${provider} integration updated` });
    setMetaToken('');
    setMetaVerify('');
    setMetaSecret('');
    setGoogleKey('');
    load();
  }

  async function testMeta() {
    setTestingMeta(true);
    try {
      const res = await apiFetch('/api/lead-integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test_meta' }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) {
        toast({ title: 'Meta test failed', description: d?.error || 'Check access token.', variant: 'destructive' });
      } else {
        setMetaPages(d.pages || []);
        toast({ title: 'Connected to Meta Graph API', description: `Found ${(d.pages || []).length} Facebook Page(s).` });
      }
      load();
    } finally {
      setTestingMeta(false);
    }
  }

  async function generatePartnerKey() {
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate_partner_key' }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.api_key) {
      setGeneratedKey(d.api_key);
      toast({ title: 'Partner API key generated', description: 'Copy it now — it will not be shown again.' });
      load();
    }
  }

  async function saveMapping(e: React.FormEvent) {
    e.preventDefault();
    if (!mapFormId.trim()) return;
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_mapping',
        provider: mapProvider,
        form_id: mapFormId.trim(),
        form_name: mapFormName.trim() || mapFormId.trim(),
        default_loan_category: mapCategory,
        is_enabled: true,
      }),
    });
    if (res.ok) {
      setMapFormId('');
      setMapFormName('');
      toast({ title: 'Form mapping saved' });
      load();
    }
  }

  async function saveRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim()) return;
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_rule',
        name: ruleName.trim(),
        strategy: ruleStrategy,
        match_city: ruleCity || null,
        match_loan_category: ruleCategory || null,
        match_lead_source: ruleSource || null,
        team_member_ids: ruleStrategy === 'team' ? [] : ruleEmployee ? [ruleEmployee] : members.map((m) => m.id),
        team_name: ruleStrategy === 'team' ? ruleTeam || null : null,
        create_followup_task: true,
        send_whatsapp_welcome: ruleWaWelcome,
        is_active: true,
      }),
    });
    if (res.ok) {
      setRuleName('');
      setRuleCity('');
      setRuleCategory('');
      setRuleSource('');
      toast({ title: 'Assignment rule saved' });
      load();
    }
  }

  async function retryEvent(eventId: string) {
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'retry_event', event_id: eventId }),
    });
    const d = await res.json().catch(() => ({}));
    toast({ title: d.ok ? 'Event reprocessed' : 'Retry failed', description: d?.result?.message || d?.error });
    load();
  }

  async function runSlaCheck() {
    const res = await apiFetch('/api/lead-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'run_sla_check' }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) toast({ title: 'SLA follow-up check complete', description: `${d.notified || 0} new notification(s) created.` });
  }

  if (loading) {
    return <div className="py-20 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Plug className="h-6 w-6 text-primary" /> Lead Integrations &amp; Auto-Distribution
          </h1>
          <p className="text-sm text-muted-foreground">
            Connect website forms, Meta Lead Ads, Google Ads, WhatsApp, and Partner APIs directly into your CRM.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={runSlaCheck}>Run Uncontacted SLA Check</Button>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh</Button>
        </div>
      </div>

      {migrationPending ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-3 text-xs text-amber-800">
            Run <code>supabase/migrations/20261224010000_lead_capture_automation.sql</code> in Supabase SQL Editor to activate lead capture integrations, mappings, assignment rules, and webhook logs.
          </CardContent>
        </Card>
      ) : null}

      <Tabs defaultValue="channels" className="space-y-4">
        <TabsList>
          <TabsTrigger value="channels">Channels ({integrations.length})</TabsTrigger>
          <TabsTrigger value="mappings">Form Mappings ({mappings.length})</TabsTrigger>
          <TabsTrigger value="rules">Assignment Rules ({rules.length})</TabsTrigger>
          <TabsTrigger value="logs">Webhook Logs ({events.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="channels" className="space-y-4">
          {generatedKey ? (
            <Card className="border-emerald-300 bg-emerald-50">
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div>
                  <div className="font-semibold text-emerald-900">New Partner API Key (copy now — shown once):</div>
                  <code className="mt-1 block break-all rounded bg-white px-2 py-1 text-emerald-900">{generatedKey}</code>
                </div>
                <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(generatedKey); toast({ title: 'API key copied' }); }}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            {integrations.map((item) => (
              <Card key={item.provider}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">{item.display_name}</CardTitle>
                      <CardDescription className="text-xs">{INSTRUCTIONS[item.provider]}</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={item.status === 'connected' ? 'default' : item.status === 'error' ? 'destructive' : 'secondary'} className="capitalize">
                        {item.status}
                      </Badge>
                      <Switch
                        checked={item.is_enabled}
                        onCheckedChange={(v) => saveIntegration(item.provider, { is_enabled: v })}
                      />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2 rounded bg-muted/30 p-2 text-[11px]">
                    <div><span className="text-muted-foreground">Last Sync</span><div className="font-medium">{item.last_sync_at ? new Date(item.last_sync_at).toLocaleDateString('en-IN') : '—'}</div></div>
                    <div><span className="text-muted-foreground">Last Lead</span><div className="font-medium">{item.last_lead_at ? new Date(item.last_lead_at).toLocaleDateString('en-IN') : '—'}</div></div>
                    <div><span className="text-muted-foreground">Failed</span><div className={`font-medium ${item.failed_events > 0 ? 'text-red-600' : ''}`}>{item.failed_events}</div></div>
                  </div>

                  {webhooks[item.provider] ? (
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate rounded border bg-background px-2 py-1 text-[11px]">{webhooks[item.provider]}</code>
                      <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => { navigator.clipboard.writeText(webhooks[item.provider]); toast({ title: 'Webhook URL copied' }); }}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : null}

                  {item.provider === 'meta' ? (
                    <div className="space-y-2 border-t pt-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input type="password" className="h-8 text-xs" placeholder={item.has_access_token ? 'Access Token saved (replace)' : 'Meta Access Token'} value={metaToken} onChange={(e) => setMetaToken(e.target.value)} />
                        <Input type="password" className="h-8 text-xs" placeholder={item.has_verify_token ? 'Verify Token saved (replace)' : 'Webhook Verify Token'} value={metaVerify} onChange={(e) => setMetaVerify(e.target.value)} />
                      </div>
                      <Input type="password" className="h-8 text-xs" placeholder={item.has_app_secret ? 'App Secret saved (replace)' : 'Meta App Secret (HMAC)'} value={metaSecret} onChange={(e) => setMetaSecret(e.target.value)} />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" className="h-7 text-xs" onClick={() => saveIntegration('meta', { access_token: metaToken || undefined, webhook_verify_token: metaVerify || undefined, app_secret: metaSecret || undefined })}>
                          <ShieldCheck className="mr-1 h-3 w-3" /> Save Encrypted
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={testingMeta} onClick={testMeta}>
                          {testingMeta ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <CheckCircle2 className="mr-1 h-3 w-3" />} Test &amp; Fetch Pages
                        </Button>
                      </div>
                      {metaPages.length > 0 ? (
                        <div className="rounded border p-2 text-[11px]">
                          {metaPages.map((p) => (
                            <div key={p.id} className="mb-1">
                              <strong>{p.name}</strong> ({p.forms.length} forms)
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {item.provider === 'google' ? (
                    <div className="flex gap-2 border-t pt-2">
                      <Input type="password" className="h-8 text-xs" placeholder={item.has_app_secret ? 'Webhook Key saved (replace)' : 'Google Ads Webhook Key'} value={googleKey} onChange={(e) => setGoogleKey(e.target.value)} />
                      <Button size="sm" className="h-8 text-xs" onClick={() => saveIntegration('google', { app_secret: googleKey || undefined })}>Save</Button>
                    </div>
                  ) : null}

                  {item.provider === 'partner' ? (
                    <div className="flex items-center justify-between border-t pt-2">
                      <span className="text-muted-foreground">{item.has_api_key ? 'API key active (hashed on server)' : 'No API key generated yet'}</span>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={generatePartnerKey}>
                        <KeyRound className="mr-1 h-3 w-3" /> {item.has_api_key ? 'Rotate Key' : 'Generate Key'}
                      </Button>
                    </div>
                  ) : null}

                  {item.last_error ? <div className="text-[11px] text-red-600">{item.last_error}</div> : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="mappings" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Add Form Mapping</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={saveMapping} className="grid gap-3 sm:grid-cols-5">
                <Select value={mapProvider} onValueChange={setMapProvider}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="meta">Meta (FB / IG)</SelectItem>
                    <SelectItem value="google">Google Ads</SelectItem>
                    <SelectItem value="partner">Partner</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Form ID" value={mapFormId} onChange={(e) => setMapFormId(e.target.value)} required />
                <Input placeholder="Form Name" value={mapFormName} onChange={(e) => setMapFormName(e.target.value)} />
                <Input placeholder="Default Loan Category" value={mapCategory} onChange={(e) => setMapCategory(e.target.value)} />
                <Button type="submit"><Plus className="mr-1.5 h-4 w-4" /> Save</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <Table>
                <TableHeader><TableRow><TableHead>Provider</TableHead><TableHead>Form</TableHead><TableHead>Default Category</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {mappings.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">No form mappings yet.</TableCell></TableRow>
                  ) : mappings.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs uppercase">{m.provider}</TableCell>
                      <TableCell className="text-xs"><div className="font-medium">{m.form_name || m.form_id}</div><div className="font-mono text-[10px] text-muted-foreground">{m.form_id}</div></TableCell>
                      <TableCell className="text-xs">{m.default_loan_category || '—'}</TableCell>
                      <TableCell><Badge variant={m.is_enabled ? 'default' : 'secondary'}>{m.is_enabled ? 'Enabled' : 'Disabled'}</Badge></TableCell>
                      <TableCell>
                        <Button size="icon" variant="ghost" onClick={async () => { await apiFetch(`/api/lead-integrations?resource=mapping&id=${m.id}`, { method: 'DELETE' }); load(); }}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rules" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Add Automatic Assignment Rule</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={saveRule} className="grid gap-3 sm:grid-cols-3">
                <div><Label className="text-xs">Rule Name</Label><Input value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="e.g., Mumbai Home Loans" required /></div>
                <div>
                  <Label className="text-xs">Strategy</Label>
                  <Select value={ruleStrategy} onValueChange={setRuleStrategy}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="round_robin">Round-Robin</SelectItem>
                      <SelectItem value="employee">Specific Employee</SelectItem>
                      <SelectItem value="team">Team / Department</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label className="text-xs">Match City (optional)</Label><Input value={ruleCity} onChange={(e) => setRuleCity(e.target.value)} placeholder="e.g., Mumbai" /></div>
                <div><Label className="text-xs">Match Loan Category</Label><Input value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)} placeholder="e.g., Home Loan" /></div>
                <div><Label className="text-xs">Match Lead Source</Label><Input value={ruleSource} onChange={(e) => setRuleSource(e.target.value)} placeholder="e.g., Facebook Ads" /></div>
                {ruleStrategy === 'team' ? (
                  <div><Label className="text-xs">Department / Team Name</Label><Input value={ruleTeam} onChange={(e) => setRuleTeam(e.target.value)} placeholder="e.g., Sales" /></div>
                ) : (
                  <div>
                    <Label className="text-xs">Employee (optional for RR)</Label>
                    <Select value={ruleEmployee || 'all'} onValueChange={(v) => setRuleEmployee(v === 'all' ? '' : v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Active Employees</SelectItem>
                        {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Switch checked={ruleWaWelcome} onCheckedChange={setRuleWaWelcome} id="rule-wa" />
                  <Label htmlFor="rule-wa" className="text-xs">Send approved WhatsApp welcome template (when opted in)</Label>
                </div>
                <Button type="submit"><Plus className="mr-1.5 h-4 w-4" /> Save Rule</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <Table>
                <TableHeader><TableRow><TableHead>Rule</TableHead><TableHead>Strategy</TableHead><TableHead>Filters</TableHead><TableHead>WhatsApp</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {rules.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">Default round-robin across active employees is used until custom rules are added.</TableCell></TableRow>
                  ) : rules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-xs">{r.name}</TableCell>
                      <TableCell className="text-xs capitalize">{r.strategy.replace('_', ' ')}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{[r.match_city, r.match_loan_category, r.match_lead_source].filter(Boolean).join(' · ') || 'All leads'}</TableCell>
                      <TableCell className="text-xs">{r.send_whatsapp_welcome ? 'Welcome ON' : 'Off'}</TableCell>
                      <TableCell>
                        <Button size="icon" variant="ghost" onClick={async () => { await apiFetch(`/api/lead-integrations?resource=rule&id=${r.id}`, { method: 'DELETE' }); load(); }}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <Table>
                <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Provider</TableHead><TableHead>Event</TableHead><TableHead>Status</TableHead><TableHead>Error</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {events.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="py-6 text-center text-xs text-muted-foreground">No webhook events recorded yet.</TableCell></TableRow>
                  ) : events.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="text-xs">{new Date(ev.created_at).toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-xs uppercase">{ev.provider}</TableCell>
                      <TableCell className="text-xs">{ev.event_type}</TableCell>
                      <TableCell><Badge variant={ev.status === 'failed' ? 'destructive' : ev.status === 'created' ? 'default' : 'secondary'}>{ev.status}</Badge></TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{ev.error_message || '—'}</TableCell>
                      <TableCell>
                        {ev.status === 'failed' ? (
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => retryEvent(ev.id)}>
                            <RotateCw className="mr-1 h-3 w-3" /> Retry
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
