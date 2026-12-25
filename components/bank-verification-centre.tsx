'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  History,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FreshnessBadge, SafeExternalLink } from '@/components/freshness-badge';
import { getSupabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import {
  DEFAULT_VERIFICATION_SCHEDULE,
  SETTINGS_KEYS,
  computeFreshnessStatus,
  formatRateDisplay,
  loadPendingUpdates,
  loadVerificationHistory,
  loadVerificationMeta,
  loadVerificationSchedule,
  safeExternalUrl,
  saveSetting,
  type FreshnessStatus,
  type PendingBankUpdate,
  type ProductVerificationMeta,
  type VerificationHistoryEntry,
  type VerificationMetaMap,
  type VerificationScheduleConfig,
} from '@/lib/bank-verification';
import type { Lender, LoanProduct } from '@/lib/types';

const PRIORITY_BANK_KEYWORDS = [
  'sbi',
  'hdfc',
  'icici',
  'axis',
  'baroda',
  'pnb',
  'canara',
  'union bank',
  'kotak',
  'idfc',
  'federal',
  'indusind',
  'lic housing',
];

const KEY_LOAN_CATEGORIES = [
  'All',
  'Home Loan',
  'Personal Loan',
  'Business Loan',
  'Loan Against Property',
  'Mortgage Loan',
  'Gold Loan',
  'New Car Loan',
  'Used Car Loan',
  'Home Loan Top-up',
  'Loan Balance Transfer',
];

function linkStatusBadge(status?: string) {
  if (!status) return <Badge variant="secondary" className="text-[10px]">Unchecked</Badge>;
  if (status === 'ok') return <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10px] text-[#16875D] dark:text-[#2DBF91]">Live &amp; Verified</Badge>;
  if (status === 'redirect_ok') return <Badge variant="outline" className="border-sky-200 bg-sky-50 text-[10px] text-sky-700">Redirect OK</Badge>;
  if (status === 'login_required') return <Badge variant="outline" className="border-amber-200 bg-amber-50 text-[10px] text-amber-800">Login Required</Badge>;
  if (status === 'blocked') return <Badge variant="outline" className="border-amber-200 bg-amber-50 text-[10px] text-amber-800">Bot Protection</Badge>;
  if (status === 'product_mismatch') return <Badge variant="outline" className="border-orange-200 bg-orange-50 text-[10px] text-orange-800">Wrong Product Page</Badge>;
  if (status === 'domain_mismatch') return <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] text-red-700">Domain Mismatch</Badge>;
  if (status === 'soft_404') return <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] text-red-700">Soft 404</Badge>;
  return <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] text-red-700">Broken / Unreachable</Badge>;
}

export function BankVerificationCentre() {
  const { apiFetch } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [metaMap, setMetaMap] = useState<VerificationMetaMap>({});
  const [pending, setPending] = useState<PendingBankUpdate[]>([]);
  const [history, setHistory] = useState<VerificationHistoryEntry[]>([]);
  const [schedule, setSchedule] = useState<VerificationScheduleConfig>(DEFAULT_VERIFICATION_SCHEDULE);
  const [dueStatus, setDueStatus] = useState<Record<string, boolean>>({});

  const [search, setSearch] = useState('');
  const [loanFilter, setLoanFilter] = useState('All');
  const [freshnessFilter, setFreshnessFilter] = useState<'All' | FreshnessStatus>('All');
  const [priorityOnly, setPriorityOnly] = useState(true);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [rowBusy, setRowBusy] = useState<Record<string, boolean>>({});
  const [approvalBusy, setApprovalBusy] = useState<Record<string, boolean>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabase();
    if (!supabase) {
      setNotice({ tone: 'err', text: 'Database is not configured.' });
      setLoading(false);
      return;
    }
    const [lRes, pRes, meta, pend, hist, sched] = await Promise.all([
      supabase.from('lenders').select('*').order('brand_name'),
      supabase.from('loan_products').select('*').order('product_name'),
      loadVerificationMeta(),
      loadPendingUpdates(),
      loadVerificationHistory(),
      loadVerificationSchedule(),
    ]);
    setLenders((lRes.data || []) as Lender[]);
    setProducts((pRes.data || []) as LoanProduct[]);
    setMetaMap(meta);
    setPending(pend);
    setHistory(hist);
    setSchedule(sched);

    try {
      const sRes = await apiFetch('/api/bank-verification/schedule');
      if (sRes.ok) {
        const sd = await sRes.json();
        if (sd?.due) setDueStatus(sd.due);
      }
    } catch {
      // Non-blocking
    }
    setLoading(false);
  }, [apiFetch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const lenderById = useMemo(() => new Map(lenders.map(l => [l.id, l])), [lenders]);

  const enrichedRows = useMemo(() => {
    return products
      .filter(p => lenderById.has(p.lender_id))
      .map(p => {
        const lender = lenderById.get(p.lender_id)!;
        const meta = metaMap[p.id];
        const applyCheck = meta?.link_checks?.apply_url;
        const linkBroken = Boolean(
          applyCheck && ['broken', 'soft_404', 'unreachable', 'domain_mismatch'].includes(applyCheck.status)
        );
        const freshness = computeFreshnessStatus(meta?.last_verified_at || p.last_verified_at, {
          sourceUnavailable: meta?.source_unavailable,
          linkBroken,
        });
        const isPriority = PRIORITY_BANK_KEYWORDS.some(kw =>
          `${lender.brand_name || ''} ${lender.legal_name}`.toLowerCase().includes(kw)
        );
        return { product: p, lender, meta, freshness, linkBroken, isPriority };
      })
      .sort((a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        return (a.lender.brand_name || a.lender.legal_name).localeCompare(b.lender.brand_name || b.lender.legal_name);
      });
  }, [products, lenderById, metaMap]);

  const filteredRows = useMemo(() => {
    return enrichedRows.filter(r => {
      if (priorityOnly && !r.isPriority) return false;
      if (loanFilter !== 'All' && r.product.product_name !== loanFilter) return false;
      if (freshnessFilter !== 'All' && r.freshness !== freshnessFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const name = `${r.lender.brand_name || ''} ${r.lender.legal_name} ${r.product.product_name}`.toLowerCase();
        if (!name.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedRows, priorityOnly, loanFilter, freshnessFilter, search]);

  const counts = useMemo(() => {
    const out = {
      verifiedToday: 0,
      recentlyVerified: 0,
      verificationRequired: 0,
      outdated: 0,
      sourceUnavailable: 0,
      brokenLinks: 0,
      pendingApprovals: pending.filter(p => p.status === 'pending').length,
    };
    for (const r of enrichedRows) {
      if (r.freshness === 'Verified Today') out.verifiedToday++;
      else if (r.freshness === 'Recently Verified') out.recentlyVerified++;
      else if (r.freshness === 'Verification Required') out.verificationRequired++;
      else if (r.freshness === 'Outdated') out.outdated++;
      else out.sourceUnavailable++;
      if (r.linkBroken) out.brokenLinks++;
    }
    return out;
  }, [enrichedRows, pending]);

  async function stagePendingUpdates(newItems: PendingBankUpdate[]) {
    if (newItems.length === 0) return;
    const deduped = [...pending];
    for (const item of newItems) {
      const existingIdx = deduped.findIndex(
        x => x.status === 'pending' && x.product_id === item.product_id
      );
      if (existingIdx >= 0) {
        deduped[existingIdx] = item;
      } else {
        deduped.unshift(item);
      }
    }
    const trimmed = deduped.slice(0, 150);
    setPending(trimmed);
    await saveSetting(SETTINGS_KEYS.pending, trimmed);
  }

  async function checkLinksForRows(targets: typeof enrichedRows, label: string) {
    if (targets.length === 0) return;
    setBusyAction(label);
    setProgress(10);
    setNotice(null);

    try {
      const nextMeta: VerificationMetaMap = { ...metaMap };
      const staged: PendingBankUpdate[] = [];
      let brokenCount = 0;
      let repairSuggestions = 0;

      const batchSize = 15;
      for (let i = 0; i < targets.length; i += batchSize) {
        const chunk = targets.slice(i, i + batchSize);
        const res = await apiFetch('/api/bank-verification/check-links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: chunk.map(r => ({
              product_id: r.product.id,
              lender_id: r.lender.id,
              lender_name: r.lender.brand_name || r.lender.legal_name,
              product_name: r.product.product_name,
              website: r.lender.website,
              official_application_url: r.product.official_application_url,
              product_description_url: r.meta?.product_description_url,
              interest_rate_url: r.meta?.interest_rate_url,
              eligibility_url: r.meta?.eligibility_url,
              processing_fee_url: r.meta?.processing_fee_url,
              auto_discover_replacement: true,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Link check failed.');

        for (const itemRes of data.results || []) {
          const row = chunk.find(c => c.product.id === itemRes.product_id);
          if (!row) continue;
          const prevMeta: ProductVerificationMeta = nextMeta[itemRes.product_id] || {
            product_id: itemRes.product_id,
          };
          nextMeta[itemRes.product_id] = {
            ...prevMeta,
            link_checks: { ...(prevMeta.link_checks || {}), ...itemRes.checks },
            source_unavailable: itemRes.has_broken && !itemRes.suggested_apply_url,
            last_checked_at: itemRes.checked_at,
          };
          if (itemRes.has_broken) brokenCount += 1;

          if (itemRes.suggested_apply_url && itemRes.suggested_apply_url !== row.product.official_application_url) {
            repairSuggestions += 1;
            staged.push({
              id: `upd-link-${Date.now()}-${row.product.id.slice(0, 6)}`,
              product_id: row.product.id,
              lender_id: row.lender.id,
              lender_name: row.lender.brand_name || row.lender.legal_name,
              product_name: row.product.product_name,
              source_url: itemRes.suggested_apply_url,
              source_priority: 'Official Product Page',
              effective_date: new Date().toISOString().slice(0, 10),
              notes: itemRes.suggested_reason || 'Official verified link replacement discovered.',
              changes: [
                {
                  field: 'official_application_url',
                  label: 'Official Apply URL',
                  old_value: row.product.official_application_url,
                  new_value: itemRes.suggested_apply_url,
                  target: 'product',
                },
                {
                  field: 'product_description_url',
                  label: 'Product Description URL',
                  old_value: row.meta?.product_description_url || null,
                  new_value: itemRes.suggested_apply_url,
                  target: 'meta',
                },
              ],
              status: 'pending',
              discovered_at: new Date().toISOString(),
            });
          }
        }

        setProgress(Math.min(95, Math.round(((i + chunk.length) / targets.length) * 100)));
      }

      setMetaMap(nextMeta);
      await saveSetting(SETTINGS_KEYS.meta, nextMeta);
      if (staged.length > 0) {
        await stagePendingUpdates(staged);
      }

      const nextSched = { ...schedule, last_links_check_at: new Date().toISOString() };
      setSchedule(nextSched);
      await apiFetch('/api/bank-verification/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextSched),
      });

      setProgress(100);
      setNotice({
        tone: brokenCount > 0 ? 'warn' : 'ok',
        text: `Checked ${targets.length} loan product(s): ${brokenCount} broken/unreachable link(s) flagged, ${repairSuggestions} verified replacement URL(s) staged for Admin approval.`,
      });
    } catch (e) {
      setNotice({ tone: 'err', text: e instanceof Error ? e.message : 'Link check failed.' });
    } finally {
      setBusyAction(null);
      setTimeout(() => setProgress(0), 600);
    }
  }

  async function researchSingleProduct(row: (typeof enrichedRows)[number]) {
    setRowBusy(prev => ({ ...prev, [row.product.id]: true }));
    setNotice(null);
    try {
      const res = await apiFetch('/api/bank-verification/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: row.product.id,
          lender_id: row.lender.id,
          lender_name: row.lender.brand_name || row.lender.legal_name,
          product_name: row.product.product_name,
          website: row.lender.website,
          current: {
            interest_min: row.product.interest_min,
            interest_max: row.product.interest_max,
            processing_fee_pct: row.product.processing_fee_pct,
            official_application_url: row.product.official_application_url,
            product_description_url: row.meta?.product_description_url,
            interest_rate_url: row.meta?.interest_rate_url,
            eligibility_url: row.meta?.eligibility_url,
            processing_fee_url: row.meta?.processing_fee_url,
            min_income_monthly: row.product.min_income_monthly,
            min_credit_score: row.product.min_credit_score,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Research request failed.');

      const nextMeta: VerificationMetaMap = {
        ...metaMap,
        [row.product.id]: {
          ...(metaMap[row.product.id] || { product_id: row.product.id }),
          source_unavailable: Boolean(data.source_unavailable),
          source_document_url: data.source_url || metaMap[row.product.id]?.source_document_url || null,
          source_priority: data.source_priority || metaMap[row.product.id]?.source_priority || null,
          last_checked_at: data.checked_at || new Date().toISOString(),
        },
      };
      setMetaMap(nextMeta);
      await saveSetting(SETTINGS_KEYS.meta, nextMeta);

      if (data.source_unavailable) {
        setNotice({
          tone: 'warn',
          text: `${row.lender.brand_name} ${row.product.product_name}: ${data.error || 'Official source unavailable.'}`,
        });
        return;
      }

      if (Array.isArray(data.changes) && data.changes.length > 0) {
        await stagePendingUpdates([
          {
            id: `upd-res-${Date.now()}-${row.product.id.slice(0, 6)}`,
            product_id: row.product.id,
            lender_id: row.lender.id,
            lender_name: row.lender.brand_name || row.lender.legal_name,
            product_name: row.product.product_name,
            source_url: data.source_url,
            source_priority: data.source_priority || 'Official Product Page',
            effective_date: data.effective_date || new Date().toISOString().slice(0, 10),
            notes: data.notes || null,
            changes: data.changes,
            status: 'pending',
            discovered_at: new Date().toISOString(),
          },
        ]);
        setNotice({
          tone: 'ok',
          text: `Found ${data.changes.length} update(s) for ${row.lender.brand_name} ${row.product.product_name}. Review in Pending Approvals before applying.`,
        });
      } else {
        setNotice({
          tone: data.notes ? 'warn' : 'ok',
          text: `${row.lender.brand_name} ${row.product.product_name} verified at ${data.source_url}. ${data.notes || 'No changes required.'}`,
        });
      }
    } catch (e) {
      setNotice({ tone: 'err', text: e instanceof Error ? e.message : 'Research failed.' });
    } finally {
      setRowBusy(prev => ({ ...prev, [row.product.id]: false }));
    }
  }

  async function scanPriorityRates() {
    const targets = filteredRows.slice(0, 10);
    if (targets.length === 0) return;
    setBusyAction('Scanning official bank websites...');
    setProgress(5);
    setNotice(null);
    let stagedCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const row = targets[i];
      try {
        const res = await apiFetch('/api/bank-verification/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_id: row.product.id,
            lender_id: row.lender.id,
            lender_name: row.lender.brand_name || row.lender.legal_name,
            product_name: row.product.product_name,
            website: row.lender.website,
            current: {
              interest_min: row.product.interest_min,
              interest_max: row.product.interest_max,
              processing_fee_pct: row.product.processing_fee_pct,
              official_application_url: row.product.official_application_url,
              product_description_url: row.meta?.product_description_url,
              interest_rate_url: row.meta?.interest_rate_url,
            },
          }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.changes) && data.changes.length > 0) {
          stagedCount += 1;
          await stagePendingUpdates([
            {
              id: `upd-scan-${Date.now()}-${row.product.id.slice(0, 6)}`,
              product_id: row.product.id,
              lender_id: row.lender.id,
              lender_name: row.lender.brand_name || row.lender.legal_name,
              product_name: row.product.product_name,
              source_url: data.source_url,
              source_priority: data.source_priority || 'Official Product Page',
              effective_date: data.effective_date || new Date().toISOString().slice(0, 10),
              notes: data.notes || null,
              changes: data.changes,
              status: 'pending',
              discovered_at: new Date().toISOString(),
            },
          ]);
        }
      } catch {
        // Continue scanning remaining banks cleanly
      }
      setProgress(Math.round(((i + 1) / targets.length) * 100));
    }

    const nextSched = {
      ...schedule,
      last_rates_check_at: new Date().toISOString(),
      last_products_check_at: new Date().toISOString(),
    };
    setSchedule(nextSched);
    await apiFetch('/api/bank-verification/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextSched),
    });

    setBusyAction(null);
    setTimeout(() => setProgress(0), 600);
    setNotice({
      tone: 'ok',
      text: `Scanned ${targets.length} official bank product page(s). ${stagedCount} product(s) have staged changes ready in Pending Approvals.`,
    });
    await loadAll();
  }

  async function decidePending(item: PendingBankUpdate, action: 'approve' | 'reject') {
    setApprovalBusy(prev => ({ ...prev, [item.id]: true }));
    setNotice(null);
    try {
      const res = await apiFetch('/api/bank-verification/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, update: item, reviewer: 'admin' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not process decision.');

      setPending(data.pending || []);
      setHistory(data.history || []);
      if (data.meta) setMetaMap(data.meta);

      setNotice({
        tone: 'ok',
        text:
          action === 'approve'
            ? `Approved and applied ${item.changes.length} verified change(s) for ${item.lender_name} ${item.product_name}. Calculators, comparisons, and forecasting now use the updated data.`
            : `Rejected update for ${item.lender_name} ${item.product_name}. Previously verified data was preserved.`,
      });
      if (action === 'approve') await loadAll();
    } catch (e) {
      setNotice({ tone: 'err', text: e instanceof Error ? e.message : 'Approval action failed.' });
    } finally {
      setApprovalBusy(prev => ({ ...prev, [item.id]: false }));
    }
  }

  async function saveScheduleConfig() {
    setBusyAction('Saving schedule...');
    try {
      const res = await apiFetch('/api/bank-verification/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedule),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to save schedule.');
      setSchedule(data.schedule);
      setNotice({ tone: 'ok', text: 'Automatic verification schedule saved.' });
    } catch (e) {
      setNotice({ tone: 'err', text: e instanceof Error ? e.message : 'Schedule save failed.' });
    } finally {
      setBusyAction(null);
    }
  }

  const pendingItems = pending.filter(p => p.status === 'pending');

  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" />
              Bank Data Verification Centre
            </CardTitle>
            <CardDescription>
              Audit official bank URLs, verify interest rates from official sources (prioritizing .bank.in &amp; bank rate cards), and approve changes before they update calculators or forecasting.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={Boolean(busyAction) || loading}
              onClick={() => checkLinksForRows(filteredRows.slice(0, 25), 'Checking links...')}
            >
              <Link2 className="mr-1.5 h-3.5 w-3.5" /> Check Broken Links
            </Button>
            <Button
              size="sm"
              className="bg-[#16875D] text-white hover:bg-[#0B3D2E]"
              disabled={Boolean(busyAction) || loading}
              onClick={scanPriorityRates}
            >
              {busyAction ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
              Scan Bank Websites
            </Button>
          </div>
        </div>

        {/* KPI Freshness Summary */}
        <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: 'Verified Today', value: counts.verifiedToday, tone: 'text-[#16875D] dark:text-[#2DBF91]' },
            { label: 'Recently Verified', value: counts.recentlyVerified, tone: 'text-sky-700' },
            { label: 'Verification Req.', value: counts.verificationRequired, tone: 'text-amber-700' },
            { label: 'Outdated', value: counts.outdated, tone: 'text-orange-700' },
            { label: 'Source Unavailable', value: counts.sourceUnavailable, tone: 'text-red-700' },
            { label: 'Broken Links', value: counts.brokenLinks, tone: 'text-red-700' },
            { label: 'Pending Approvals', value: counts.pendingApprovals, tone: 'text-primary' },
          ].map(k => (
            <div key={k.label} className="rounded-lg border bg-muted/40/60 px-2.5 py-2">
              <div className="text-[10px] font-medium text-muted-foreground">{k.label}</div>
              <div className={`text-lg font-bold ${k.tone}`}>{k.value}</div>
            </div>
          ))}
        </div>

        {busyAction ? (
          <div className="space-y-1 pt-2">
            <Progress value={progress} className="h-1.5" />
            <p className="text-xs text-muted-foreground">{busyAction}</p>
          </div>
        ) : null}

        {notice ? (
          <Alert
            className={
              notice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : notice.tone === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-red-200 bg-red-50 text-red-900'
            }
          >
            {notice.tone === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            <AlertDescription className="text-xs">{notice.text}</AlertDescription>
          </Alert>
        ) : null}
      </CardHeader>

      <CardContent>
        <Tabs defaultValue={pendingItems.length > 0 ? 'approvals' : 'products'}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="products">Bank Products ({filteredRows.length})</TabsTrigger>
            <TabsTrigger value="approvals">
              Pending Approvals ({pendingItems.length})
            </TabsTrigger>
            <TabsTrigger value="links">Link Audit Report</TabsTrigger>
            <TabsTrigger value="history">Update History ({history.length})</TabsTrigger>
            <TabsTrigger value="schedule">Auto-Update Schedule</TabsTrigger>
          </TabsList>

          {/* PRODUCTS TAB */}
          <TabsContent value="products" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Filter bank or product..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select value={loanFilter} onValueChange={setLoanFilter}>
                <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KEY_LOAN_CATEGORIES.map(c => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={freshnessFilter} onValueChange={v => setFreshnessFilter(v as typeof freshnessFilter)}>
                <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['All', 'Verified Today', 'Recently Verified', 'Verification Required', 'Outdated', 'Source Unavailable'].map(s => (
                    <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs">
                <Switch id="prio-only" checked={priorityOnly} onCheckedChange={setPriorityOnly} />
                <Label htmlFor="prio-only" className="cursor-pointer text-xs">Major Banks First</Label>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead>Bank &amp; Product</TableHead>
                    <TableHead>Interest Rate</TableHead>
                    <TableHead>Fee</TableHead>
                    <TableHead>Freshness</TableHead>
                    <TableHead>Apply Link Status</TableHead>
                    <TableHead>Source URL</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={7} className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></TableCell></TableRow>
                  ) : filteredRows.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">No matching bank products.</TableCell></TableRow>
                  ) : (
                    filteredRows.slice(0, 60).map(row => {
                      const applyCheck = row.meta?.link_checks?.apply_url;
                      return (
                        <TableRow key={row.product.id} className="text-xs">
                          <TableCell>
                            <div className="font-medium text-foreground">
                              {row.lender.brand_name || row.lender.legal_name}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{row.product.product_name}</div>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{formatRateDisplay(row.product.interest_min, row.product.interest_max)}</div>
                            {row.meta?.rate_type ? (
                              <div className="text-[10px] text-muted-foreground">{row.meta.rate_type}</div>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            {row.product.processing_fee_pct != null ? `${row.product.processing_fee_pct}%` : 'Not Available'}
                          </TableCell>
                          <TableCell>
                            <FreshnessBadge
                              compact
                              lastVerifiedAt={row.meta?.last_verified_at || row.product.last_verified_at}
                              sourceUnavailable={row.meta?.source_unavailable}
                              linkBroken={row.linkBroken}
                            />
                            <div className="mt-0.5 text-[10px] text-muted-foreground">
                              {row.product.last_verified_at || 'Never'}
                            </div>
                          </TableCell>
                          <TableCell>
                            {linkStatusBadge(applyCheck?.status)}
                            {applyCheck?.error ? (
                              <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-muted-foreground" title={applyCheck.error}>
                                {applyCheck.error}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <SafeExternalLink
                              href={row.meta?.source_document_url || row.product.official_application_url}
                              label="Official page"
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              broken={row.linkBroken}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                disabled={Boolean(rowBusy[row.product.id]) || Boolean(busyAction)}
                                onClick={() => checkLinksForRows([row], `Checking ${row.lender.brand_name}...`)}
                              >
                                Verify Link
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-[11px]"
                                disabled={Boolean(rowBusy[row.product.id]) || Boolean(busyAction)}
                                onClick={() => researchSingleProduct(row)}
                              >
                                {rowBusy[row.product.id] ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Research'}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* PENDING APPROVALS TAB */}
          <TabsContent value="approvals" className="mt-4 space-y-3">
            {pendingItems.length === 0 ? (
              <Alert>
                <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                <AlertTitle className="text-sm">All clear — no pending changes</AlertTitle>
                <AlertDescription className="text-xs">
                  Run &ldquo;Check Broken Links&rdquo; or &ldquo;Scan Bank Websites&rdquo; to discover updated official bank links and interest rates. Existing verified data is never overwritten without Admin approval.
                </AlertDescription>
              </Alert>
            ) : (
              pendingItems.map(item => (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-amber-50/30 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-foreground">
                        {item.lender_name} — {item.product_name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline" className="bg-white text-[10px]">{item.source_priority}</Badge>
                        <span>Effective: {item.effective_date || 'Not disclosed'}</span>
                        <span>Discovered: {new Date(item.discovered_at).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 border-red-200 text-red-700 hover:bg-red-50"
                        disabled={Boolean(approvalBusy[item.id])}
                        onClick={() => decidePending(item, 'reject')}
                      >
                        <X className="mr-1 h-3.5 w-3.5" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        className="h-8 bg-[#16875D] text-white hover:bg-[#0B3D2E]"
                        disabled={Boolean(approvalBusy[item.id])}
                        onClick={() => decidePending(item, 'approve')}
                      >
                        {approvalBusy[item.id] ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1 h-3.5 w-3.5" />
                        )}
                        Approve &amp; Apply
                      </Button>
                    </div>
                  </div>

                  {item.notes ? <p className="mt-2 text-xs text-slate-700">{item.notes}</p> : null}

                  <div className="mt-2 flex items-center gap-1.5 text-xs">
                    <Globe className="h-3.5 w-3.5 text-primary" />
                    <span className="text-muted-foreground">Official source:</span>
                    {safeExternalUrl(item.source_url) ? (
                      <a
                        href={safeExternalUrl(item.source_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 break-all font-medium text-primary hover:underline"
                      >
                        {item.source_url} <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-red-600">Invalid URL</span>
                    )}
                  </div>

                  <div className="mt-3 overflow-x-auto rounded-lg border bg-white">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40 text-xs">
                          <TableHead>Field</TableHead>
                          <TableHead>Previous Value (Old)</TableHead>
                          <TableHead>Discovered Value (New)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {item.changes.map((c, idx) => (
                          <TableRow key={`${item.id}-${idx}`} className="text-xs">
                            <TableCell className="font-medium text-foreground">{c.label}</TableCell>
                            <TableCell className="max-w-xs break-all text-muted-foreground">
                              {c.old_value || 'Not Available'}
                            </TableCell>
                            <TableCell className="max-w-xs break-all font-medium text-[#16875D] dark:text-[#2DBF91]">
                              {c.new_value || 'Not Available'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))
            )}
          </TabsContent>

          {/* LINK AUDIT TAB */}
          <TabsContent value="links" className="mt-4">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead>Bank &amp; Product</TableHead>
                    <TableHead>Link Type</TableHead>
                    <TableHead>HTTP</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Domain Match</TableHead>
                    <TableHead>Product Match</TableHead>
                    <TableHead>Details / Final URL</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enrichedRows.flatMap(row => {
                    const checks = row.meta?.link_checks;
                    if (!checks) return [];
                    return Object.entries(checks).map(([key, c]) => {
                      if (!c) return null;
                      return (
                        <TableRow key={`${row.product.id}-${key}`} className="text-xs">
                          <TableCell>
                            <div className="font-medium">{row.lender.brand_name || row.lender.legal_name}</div>
                            <div className="text-[10px] text-muted-foreground">{row.product.product_name}</div>
                          </TableCell>
                          <TableCell className="capitalize">{key.replace(/_/g, ' ')}</TableCell>
                          <TableCell>{c.http_code ?? '—'}</TableCell>
                          <TableCell>{linkStatusBadge(c.status)}</TableCell>
                          <TableCell>
                            {c.domain_match ? (
                              <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                            ) : (
                              <XCircle className="h-4 w-4 text-red-600" />
                            )}
                          </TableCell>
                          <TableCell>
                            {c.product_match ? (
                              <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-600" />
                            )}
                          </TableCell>
                          <TableCell className="max-w-xs">
                            {c.error ? <div className="text-red-700">{c.error}</div> : null}
                            {c.redirected ? (
                              <div className="truncate text-[10px] text-sky-700" title={c.final_url}>
                                Redirected → {c.final_url}
                              </div>
                            ) : (
                              <div className="truncate text-[10px] text-muted-foreground" title={c.final_url}>
                                {c.page_title || c.final_url}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    });
                  }).filter(Boolean).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                        No link checks run yet. Click &ldquo;Check Broken Links&rdquo; above to audit bank URLs.
                      </TableCell>
                    </TableRow>
                  ) : (
                    enrichedRows.flatMap(row => {
                      const checks = row.meta?.link_checks;
                      if (!checks) return [];
                      return Object.entries(checks).map(([key, c]) => {
                        if (!c) return null;
                        return (
                          <TableRow key={`${row.product.id}-${key}`} className="text-xs">
                            <TableCell>
                              <div className="font-medium">{row.lender.brand_name || row.lender.legal_name}</div>
                              <div className="text-[10px] text-muted-foreground">{row.product.product_name}</div>
                            </TableCell>
                            <TableCell className="capitalize">{key.replace(/_/g, ' ')}</TableCell>
                            <TableCell>{c.http_code ?? '—'}</TableCell>
                            <TableCell>{linkStatusBadge(c.status)}</TableCell>
                            <TableCell>
                              {c.domain_match ? (
                                <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                            </TableCell>
                            <TableCell>
                              {c.product_match ? (
                                <CheckCircle2 className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                              ) : (
                                <AlertTriangle className="h-4 w-4 text-amber-600" />
                              )}
                            </TableCell>
                            <TableCell className="max-w-xs">
                              {c.error ? <div className="text-red-700">{c.error}</div> : null}
                              {c.redirected ? (
                                <div className="truncate text-[10px] text-sky-700" title={c.final_url}>
                                  Redirected → {c.final_url}
                                </div>
                              ) : (
                                <div className="truncate text-[10px] text-muted-foreground" title={c.final_url}>
                                  {c.page_title || c.final_url}
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      });
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* HISTORY TAB */}
          <TabsContent value="history" className="mt-4">
            {history.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No verification approvals or rejections recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 text-xs">
                      <TableHead>When</TableHead>
                      <TableHead>Lender / Product</TableHead>
                      <TableHead>Decision</TableHead>
                      <TableHead>Summary</TableHead>
                      <TableHead>Source</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map(h => (
                      <TableRow key={h.id} className="text-xs">
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {new Date(h.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{h.lender_name}</div>
                          <div className="text-[10px] text-muted-foreground">{h.product_name}</div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              h.action === 'approved'
                                ? 'border-emerald-200 bg-emerald-50 text-[#16875D] dark:text-[#2DBF91]'
                                : h.action === 'rejected'
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : 'border-border text-slate-700'
                            }
                          >
                            {h.action}
                          </Badge>
                        </TableCell>
                        <TableCell>{h.summary}</TableCell>
                        <TableCell>
                          <SafeExternalLink href={h.source_url} label="Source" className="inline-flex items-center gap-1 text-primary hover:underline" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          {/* SCHEDULE TAB */}
          <TabsContent value="schedule" className="mt-4 space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
                  Automatic Verification Schedule
                </div>
                <p className="text-xs text-muted-foreground">
                  Controls recommended check intervals. Discovered changes are always staged for Admin review before overwriting verified records.
                </p>
              </div>
              <Switch
                checked={schedule.enabled}
                onCheckedChange={v => setSchedule(s => ({ ...s, enabled: v }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <Label className="text-xs">Interest Rates</Label>
                <Select
                  value={schedule.interest_rates_interval}
                  onValueChange={v => setSchedule(s => ({ ...s, interest_rates_interval: v as VerificationScheduleConfig['interest_rates_interval'] }))}
                >
                  <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily (Recommended)</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="manual">Manual Only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  Last: {schedule.last_rates_check_at ? new Date(schedule.last_rates_check_at).toLocaleDateString('en-IN') : 'Never'}
                  {dueStatus.interest_rates ? ' · Due now' : ''}
                </p>
              </div>

              <div className="rounded-lg border p-3">
                <Label className="text-xs">Product Information</Label>
                <Select
                  value={schedule.product_info_interval}
                  onValueChange={v => setSchedule(s => ({ ...s, product_info_interval: v as VerificationScheduleConfig['product_info_interval'] }))}
                >
                  <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly (Recommended)</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="manual">Manual Only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  Last: {schedule.last_products_check_at ? new Date(schedule.last_products_check_at).toLocaleDateString('en-IN') : 'Never'}
                  {dueStatus.product_info ? ' · Due now' : ''}
                </p>
              </div>

              <div className="rounded-lg border p-3">
                <Label className="text-xs">Apply Links</Label>
                <Select
                  value={schedule.apply_links_interval}
                  onValueChange={v => setSchedule(s => ({ ...s, apply_links_interval: v as VerificationScheduleConfig['apply_links_interval'] }))}
                >
                  <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly (Recommended)</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="manual">Manual Only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  Last: {schedule.last_links_check_at ? new Date(schedule.last_links_check_at).toLocaleDateString('en-IN') : 'Never'}
                  {dueStatus.apply_links ? ' · Due now' : ''}
                </p>
              </div>

              <div className="rounded-lg border p-3">
                <Label className="text-xs">Eligibility Criteria</Label>
                <Select
                  value={schedule.eligibility_interval}
                  onValueChange={v => setSchedule(s => ({ ...s, eligibility_interval: v as VerificationScheduleConfig['eligibility_interval'] }))}
                >
                  <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly (Recommended)</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="manual">Manual Only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  Last: {schedule.last_eligibility_check_at ? new Date(schedule.last_eligibility_check_at).toLocaleDateString('en-IN') : 'Never'}
                  {dueStatus.eligibility ? ' · Due now' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <History className="h-3.5 w-3.5" />
                Respects website robots.txt rules, rate limits, and never bypasses CAPTCHA or login walls.
              </p>
              <Button size="sm" onClick={saveScheduleConfig} disabled={Boolean(busyAction)}>
                Save Schedule
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
