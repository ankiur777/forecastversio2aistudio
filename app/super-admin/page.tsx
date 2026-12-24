'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Database, Loader2, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RequireAuth } from '@/components/auth-guard';
import { AdminPaymentsDashboard } from '@/components/payments/admin-payments-dashboard';
import { useAuth } from '@/lib/auth-context';
import type { SubscriptionPlan } from '@/lib/saas-types';

type AgencyRecord = { id: string; agency_name: string; owner_name: string; owner_email: string; plan_slug: string; subscription_status: string; is_active: boolean; created_at: string };
type EnquiryRecord = { id: string; enquiry_type: string; full_name: string; email: string; phone: string | null; company_name: string | null; subject: string | null; message: string | null; status: string; created_at: string };
type CouponRecord = { id: string; code: string; discount_type: string; discount_value: number; used_count: number; max_uses: number | null; is_active: boolean };
type AnnouncementRecord = { id: string; title: string; body: string; audience: string; created_at: string };
type SuperAdminPayload = {
  migration_required: boolean;
  summary: { total_agencies: number; active_subscriptions: number; trial_accounts: number; expired_subscriptions: number; mrr: number; arr: number; open_enquiries: number };
  agencies: AgencyRecord[]; plans: SubscriptionPlan[]; enquiries: EnquiryRecord[]; coupons: CouponRecord[]; announcements: AnnouncementRecord[];
  transactions: Array<{ id: string; amount: number; currency: string; status: string; created_at: string }>;
  audit_logs: Array<{ id: string; action: string; actor_login_id?: string; created_at: string }>;
};

function fmtINR(amount: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0); }

function SuperAdminContent() {
  const { apiFetch } = useAuth();
  const [data, setData] = useState<SuperAdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planDrafts, setPlanDrafts] = useState<Record<string, Partial<SubscriptionPlan>>>({});
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'admins' | 'trials'>('all');

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await apiFetch('/api/super-admin');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json?.error || 'Could not load Super Admin console.'); return; }
      setData(json as SuperAdminPayload);
      const drafts: Record<string, Partial<SubscriptionPlan>> = {};
      for (const p of json.plans || []) drafts[p.id] = { monthly_price: p.monthly_price, annual_price: p.annual_price, gst_pct: p.gst_pct, trial_days: p.trial_days, max_users: p.max_users, is_recommended: p.is_recommended, is_active: p.is_active };
      setPlanDrafts(drafts);
    } catch { setError('Network error loading platform console.'); }
    finally { setLoading(false); }
  }, [apiFetch]);

  useEffect(() => { loadData(); }, [loadData]);

  async function savePlan(plan: SubscriptionPlan) {
    setSavingId(plan.id); setMessage(null); setError(null);
    try {
      const res = await apiFetch('/api/super-admin', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity: 'plan', id: plan.id, ...(planDrafts[plan.id] || {}) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json?.error || 'Could not update plan.'); return; }
      setMessage(`Updated pricing for ${plan.name}.`); await loadData();
    } finally { setSavingId(null); }
  }

  async function updateAgency(id: string, patch: { subscription_status?: string; plan_slug?: string; is_active?: boolean }) {
    setSavingId(id); setMessage(null);
    try {
      const res = await apiFetch('/api/super-admin', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity: 'agency', id, ...patch }) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j?.error || 'Failed to update agency.'); return; }
      setMessage('Agency updated.'); await loadData();
    } finally { setSavingId(null); }
  }

  async function updateEnquiryStatus(id: string, status: string) {
    setSavingId(id);
    try { const res = await apiFetch('/api/super-admin', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity: 'enquiry', id, status }) }); if (res.ok) await loadData(); }
    finally { setSavingId(null); }
  }

  async function handleCreateCoupon(e: FormEvent) {
    e.preventDefault(); setMessage(null); setError(null);
    const res = await apiFetch('/api/super-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create_coupon', code: couponCode, discount_type: couponType, discount_value: Number(couponValue) || 0 }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json?.error || 'Could not create coupon.'); return; }
    setCouponCode(''); setCouponValue(''); setMessage('Coupon created.'); await loadData();
  }

  async function handleCreateAnnouncement(e: FormEvent) {
    e.preventDefault(); setMessage(null); setError(null);
    const res = await apiFetch('/api/super-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create_announcement', title: annTitle, body: annBody, audience: annAudience }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json?.error || 'Could not publish announcement.'); return; }
    setAnnTitle(''); setAnnBody(''); setMessage('Announcement published.'); await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]"><ShieldCheck className="h-4 w-4" /> Platform Owner Console</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Super Admin</h1><p className="text-sm text-muted-foreground">Manage tenant agencies, configurable plan pricing, enquiries, coupons, announcements, and logs.</p></div>
        <Button variant="outline" size="sm" onClick={loadData}><RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh</Button>
      </div>
      {data?.migration_required ? <Card className="border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/30"><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base text-amber-900 dark:text-amber-200"><Database className="h-4 w-4" /> SaaS Schema Migration Required</CardTitle><CardDescription className="text-xs text-amber-800 dark:text-amber-300">Run <code className="font-mono font-semibold">supabase/migrations/20261221020000_saas_platform_schema.sql</code> in Supabase SQL Editor to enable subscription plans, agencies, enquiries, coupons, and announcements.</CardDescription></CardHeader></Card> : null}
      {error ? <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">{error}</div> : null}
      {message ? <div className="rounded-md border border-[#16A36A]/30 bg-[#16875D]/10 px-4 py-2.5 text-xs text-[#16875D] dark:text-[#2DBF91]">{message}</div> : null}
      {loading && !data ? <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /></div> : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[{ label: 'Registered Agencies', value: data.summary.total_agencies, sub: `${data.summary.trial_accounts} on trial` }, { label: 'Active Subscriptions', value: data.summary.active_subscriptions, sub: `${data.summary.expired_subscriptions} expired/cancelled` }, { label: 'MRR / ARR', value: fmtINR(data.summary.mrr), sub: `ARR: ${fmtINR(data.summary.arr)}` }, { label: 'Open Enquiries', value: data.summary.open_enquiries, sub: `${data.enquiries.length} total submissions` }].map((k) => <Card key={k.label} className="border-border"><CardHeader className="pb-2"><CardDescription className="text-xs">{k.label}</CardDescription><CardTitle className="font-mono text-2xl font-bold tabular-nums text-foreground">{k.value}</CardTitle></CardHeader><CardContent><p className="text-xs text-muted-foreground">{k.sub}</p></CardContent></Card>)}</div>
          <Tabs defaultValue="plans" className="space-y-4">
            <TabsList className="flex h-auto flex-wrap justify-start gap-1">
              <TabsTrigger value="plans">Plans & Pricing</TabsTrigger>
              <TabsTrigger value="agencies">Agencies ({data.agencies.length})</TabsTrigger>
              <TabsTrigger value="enquiries">Enquiries ({data.enquiries.length})</TabsTrigger>
              <TabsTrigger value="coupons">Coupons ({data.coupons.length})</TabsTrigger>
              <TabsTrigger value="announcements">Announcements</TabsTrigger>
              <TabsTrigger value="payments">Payments</TabsTrigger>
              <TabsTrigger value="logs">Audit Logs</TabsTrigger>
            </TabsList>
            <TabsContent value="plans"><Card className="border-border"><CardHeader><CardTitle className="text-base">Configurable Subscription Plans</CardTitle><CardDescription className="text-xs">Leave price blank to display &ldquo;Contact Sales&rdquo; publicly. Changes sync directly to <code className="font-mono">/pricing</code>.</CardDescription></CardHeader><CardContent className="space-y-4">{data.plans.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No subscription plans found yet.</p> : data.plans.map((p) => { const d = planDrafts[p.id] || {}; return (<div key={p.id} className="rounded-lg border border-border bg-background p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-foreground">{p.name}</h3><p className="text-xs text-muted-foreground">{p.target_audience}</p></div><div className="flex items-center gap-4 text-xs"><label className="flex items-center gap-1.5"><Switch checked={Boolean(d.is_recommended)} onCheckedChange={(v) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], is_recommended: v } }))} /><span>Recommended</span></label><label className="flex items-center gap-1.5"><Switch checked={Boolean(d.is_active)} onCheckedChange={(v) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], is_active: v } }))} /><span>Active</span></label></div></div><div className="grid gap-3 sm:grid-cols-5"><div><Label className="text-[11px]">Monthly (INR)</Label><Input type="number" min={0} value={d.monthly_price ?? ''} placeholder="Contact Sales" onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], monthly_price: e.target.value === '' ? null : Number(e.target.value) } }))} /></div><div><Label className="text-[11px]">Annual (INR)</Label><Input type="number" min={0} value={d.annual_price ?? ''} placeholder="Contact Sales" onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], annual_price: e.target.value === '' ? null : Number(e.target.value) } }))} /></div><div><Label className="text-[11px]">Trial Days</Label><Input type="number" min={0} value={d.trial_days ?? 14} onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], trial_days: Number(e.target.value) } }))} /></div><div><Label className="text-[11px]">Max Users</Label><Input type="number" min={1} value={d.max_users ?? ''} placeholder="Unlimited" onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], max_users: e.target.value === '' ? null : Number(e.target.value) } }))} /></div><div className="flex items-end"><Button size="sm" className="w-full bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B]" disabled={savingId === p.id} onClick={() => savePlan(p)}>{savingId === p.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}Save Plan</Button></div></div></div>); })}</CardContent></Card></TabsContent>
            <TabsContent value="agencies"><Card className="border-border"><CardHeader><CardTitle className="text-base">Tenant Agencies</CardTitle></CardHeader><CardContent>{data.agencies.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No agencies registered yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-border text-muted-foreground"><tr><th className="py-2 pr-3 font-medium">Agency</th><th className="py-2 pr-3 font-medium">Owner</th><th className="py-2 pr-3 font-medium">Plan</th><th className="py-2 pr-3 font-medium">Status</th><th className="py-2 text-right font-medium">Active</th></tr></thead><tbody className="divide-y divide-border">{data.agencies.map((ag) => <tr key={ag.id}><td className="py-2.5 pr-3 font-medium text-foreground">{ag.agency_name}</td><td className="py-2.5 pr-3 text-muted-foreground">{ag.owner_name} ({ag.owner_email})</td><td className="py-2.5 pr-3">{ag.plan_slug}</td><td className="py-2.5 pr-3"><Select value={ag.subscription_status} onValueChange={(v) => updateAgency(ag.id, { subscription_status: v })}><SelectTrigger className="h-8 w-[125px] text-xs"><SelectValue /></SelectTrigger><SelectContent>{['trial', 'active', 'past_due', 'expired', 'cancelled'].map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}</SelectContent></Select></td><td className="py-2.5 text-right"><Switch checked={ag.is_active} onCheckedChange={(v) => updateAgency(ag.id, { is_active: v })} /></td></tr>)}</tbody></table></div>}</CardContent></Card></TabsContent>
            <TabsContent value="enquiries"><Card className="border-border"><CardHeader><CardTitle className="text-base">Public Enquiries, Demo Requests & Support Tickets</CardTitle></CardHeader><CardContent>{data.enquiries.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No enquiries received yet.</p> : <div className="space-y-3">{data.enquiries.map((eq) => <div key={eq.id} className="rounded-lg border border-border bg-background p-4 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><div><span className="font-semibold uppercase text-[#16875D] dark:text-[#2DBF91]">{eq.enquiry_type}</span><span className="mx-2 text-muted-foreground">·</span><span className="font-medium text-foreground">{eq.full_name}</span><span className="ml-2 text-muted-foreground">{eq.email}</span></div><Select value={eq.status} onValueChange={(v) => updateEnquiryStatus(eq.id, v)}><SelectTrigger className="h-8 w-[130px] text-xs"><SelectValue /></SelectTrigger><SelectContent>{['New', 'In Progress', 'Resolved', 'Closed'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>{eq.subject ? <p className="mt-2 font-medium text-foreground">{eq.subject}</p> : null}{eq.message ? <p className="mt-1 text-muted-foreground">{eq.message}</p> : null}</div>)}</div>}</CardContent></Card></TabsContent>
            <TabsContent value="coupons"><div className="grid gap-6 lg:grid-cols-3"><Card className="border-border"><CardHeader><CardTitle className="text-base">Create Coupon</CardTitle></CardHeader><CardContent><form onSubmit={handleCreateCoupon} className="space-y-3"><div><Label className="text-xs">Code</Label><Input required value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="WELCOME10" /></div><div><Label className="text-xs">Type</Label><Select value={couponType} onValueChange={(v) => setCouponType(v as 'percent' | 'fixed')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="percent">Percent (%)</SelectItem><SelectItem value="fixed">Fixed (INR)</SelectItem></SelectContent></Select></div><div><Label className="text-xs">Value</Label><Input required type="number" min={1} value={couponValue} onChange={(e) => setCouponValue(e.target.value)} /></div><Button type="submit" size="sm" className="w-full"><Plus className="mr-1.5 h-3.5 w-3.5" /> Add Coupon</Button></form></CardContent></Card><Card className="border-border lg:col-span-2"><CardHeader><CardTitle className="text-base">Active Coupons</CardTitle></CardHeader><CardContent>{data.coupons.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No coupons created yet.</p> : <div className="divide-y divide-border text-xs">{data.coupons.map((c) => <div key={c.id} className="flex items-center justify-between py-2.5"><span className="font-mono font-semibold text-foreground">{c.code}</span><span className="text-muted-foreground">{c.discount_type === 'percent' ? `${c.discount_value}% off` : `${fmtINR(c.discount_value)} off`} · Used {c.used_count}</span></div>)}</div>}</CardContent></Card></div></TabsContent>
            <TabsContent value="announcements"><div className="grid gap-6 lg:grid-cols-3"><Card className="border-border"><CardHeader><CardTitle className="text-base">Publish Announcement</CardTitle></CardHeader><CardContent><form onSubmit={handleCreateAnnouncement} className="space-y-3"><div><Label className="text-xs">Title</Label><Input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} /></div><div><Label className="text-xs">Audience</Label><Select value={annAudience} onValueChange={(v) => setAnnAudience(v as 'all' | 'admins' | 'trials')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Workspaces</SelectItem><SelectItem value="admins">Admins Only</SelectItem><SelectItem value="trials">Trial Accounts</SelectItem></SelectContent></Select></div><div><Label className="text-xs">Message</Label><Textarea required rows={3} value={annBody} onChange={(e) => setAnnBody(e.target.value)} /></div><Button type="submit" size="sm" className="w-full">Publish</Button></form></CardContent></Card><Card className="border-border lg:col-span-2"><CardHeader><CardTitle className="text-base">Recent Announcements</CardTitle></CardHeader><CardContent>{data.announcements.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No announcements published.</p> : <div className="space-y-3">{data.announcements.map((a) => <div key={a.id} className="rounded-md border border-border bg-background p-3 text-xs"><div className="font-semibold text-foreground">{a.title}</div><p className="mt-1 text-muted-foreground">{a.body}</p><div className="mt-1.5 text-[11px] text-muted-foreground">Audience: {a.audience}</div></div>)}</div>}</CardContent></Card></div></TabsContent>
            <TabsContent value="payments"><AdminPaymentsDashboard /></TabsContent>
            <TabsContent value="logs"><div className="grid gap-6 lg:grid-cols-2"><Card className="border-border"><CardHeader><CardTitle className="text-base">Payment Transactions</CardTitle></CardHeader><CardContent>{data.transactions.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No payment transactions recorded yet.</p> : <div className="divide-y divide-border text-xs">{data.transactions.map((t) => <div key={t.id} className="flex items-center justify-between py-2"><span className="font-mono font-medium text-foreground">{fmtINR(t.amount)}</span><span className="text-muted-foreground">{t.status}</span></div>)}</div>}</CardContent></Card><Card className="border-border"><CardHeader><CardTitle className="text-base">Recent Audit Logs</CardTitle></CardHeader><CardContent>{data.audit_logs.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">No audit events recorded yet.</p> : <div className="divide-y divide-border text-xs">{data.audit_logs.slice(0, 15).map((log) => <div key={log.id} className="flex items-center justify-between py-2"><span className="font-medium text-foreground">{log.action}</span><span className="font-mono text-[11px] text-muted-foreground">{log.actor_login_id || '—'}</span></div>)}</div>}</CardContent></Card></div></TabsContent>
          </Tabs>
        </>
      ) : null}
    </div>
  );
}

export default function SuperAdminPage() {
  return <RequireAuth adminOnly><SuperAdminContent /></RequireAuth>;
}
