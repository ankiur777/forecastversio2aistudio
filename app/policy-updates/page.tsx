'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { getSupabase } from '@/lib/supabase';
import { useLenderData } from '@/lib/use-lender-data';
import { PRODUCT_OPTIONS } from '@/lib/products';
import { BankVerificationCentre } from '@/components/bank-verification-centre';
import type { Lender, LoanProduct } from '@/lib/types';

type Change = { field: string; old_value: string; new_value: string };

const FIELD_LABELS: Record<string, string> = {
  product_name: 'Product Name',
  min_amount: 'Min Amount (₹)',
  max_amount: 'Max Amount (₹)',
  interest_min: 'Interest Min (% p.a.)',
  interest_max: 'Interest Max (% p.a.)',
  tenure_min_months: 'Tenure Min (months)',
  tenure_max_months: 'Tenure Max (months)',
  processing_fee_pct: 'Processing Fee (% of loan)',
  min_income_monthly: 'Min Monthly Income (₹)',
  min_credit_score: 'Min Credit Score',
  min_age: 'Min Age',
  max_age: 'Max Age',
  min_work_experience_months: 'Min Work Experience (months)',
  min_business_vintage_months: 'Min Business Vintage (months)',
  max_foir_pct: 'Max FOIR (%)',
  max_ltv_pct: 'Max LTV (%)',
  official_application_url: 'Official Application URL',
  verification_status: 'Verification Status',
  data_source: 'Data Source',
};

const NUMERIC_FIELDS = new Set([
  'min_amount', 'max_amount', 'interest_min', 'interest_max', 'tenure_min_months',
  'tenure_max_months', 'processing_fee_pct', 'min_income_monthly', 'min_credit_score',
  'min_age', 'max_age', 'min_work_experience_months', 'min_business_vintage_months',
  'max_foir_pct', 'max_ltv_pct',
]);

type PolicyUpdateRow = {
  id: string;
  lender_name: string;
  product_name: string;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string | null;
  created_at: string;
};

export default function PolicyUpdatesPage() {
  const { lenders, products, loading, error } = useLenderData();
  const { toast } = useToast();
  const [lenderId, setLenderId] = useState<string>('all');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<PolicyUpdateRow[]>([]);

  const selected = useMemo(
    () => products.find(p => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );
  const selectedLender = useMemo(
    () => lenders.find(l => l.id === selected?.lender_id) || null,
    [lenders, selected]
  );

  const loadHistory = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = await supabase
      .from('policy_updates')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    setHistory((data || []) as PolicyUpdateRow[]);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!selected) {
      setDraft({});
      return;
    }
    const d: Record<string, string> = {};
    for (const f of Object.keys(FIELD_LABELS)) {
      const v = (selected as unknown as Record<string, unknown>)[f];
      d[f] = v == null ? '' : String(v);
    }
    setDraft(d);
  }, [selected]);

  const productOptions = useMemo(
    () => (lenderId === 'all' ? products : products.filter(p => p.lender_id === lenderId)),
    [products, lenderId]
  );

  function buildChanges(): Change[] {
    if (!selected) return [];
    const changes: Change[] = [];
    for (const [field, newVal] of Object.entries(draft)) {
      const current = (selected as unknown as Record<string, unknown>)[field];
      const oldStr = current == null ? '' : String(current);
      if (oldStr !== newVal) {
        changes.push({ field, old_value: oldStr, new_value: newVal });
      }
    }
    return changes;
  }

  async function save() {
    if (!selected || !selectedLender) return;
    const changes = buildChanges();
    if (changes.length === 0) {
      toast({ title: 'No changes to save', description: 'Edit at least one field first.' });
      return;
    }
    setSaving(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const update: Record<string, unknown> = {};
      for (const c of changes) {
        update[c.field] = NUMERIC_FIELDS.has(c.field)
          ? (c.new_value === '' ? null : Number(c.new_value))
          : (c.new_value === '' ? null : c.new_value);
      }
      if (changes.some(c => c.field === 'official_application_url') && update.official_application_url) {
        update.url_last_verified = new Date().toISOString().slice(0, 10);
      }
      const { error: updErr } = await supabase
        .from('loan_products')
        .update(update)
        .eq('id', selected.id);
      if (updErr) throw new Error(updErr.message);

      const { error: logErr } = await supabase.from('policy_updates').insert(
        changes.map(c => ({
          product_id: selected.id,
          lender_name: selectedLender.legal_name,
          product_name: selected.product_name,
          field_name: FIELD_LABELS[c.field] || c.field,
          old_value: c.old_value,
          new_value: c.new_value,
        }))
      );
      if (logErr) throw new Error('Policy saved but the change log failed: ' + logErr.message);

      toast({
        title: 'Policy updated',
        description: `${changes.length} change${changes.length > 1 ? 's' : ''} recorded for ${selectedLender.brand_name || selectedLender.legal_name}.`,
        variant: 'default',
      });
      setSelectedProductId(null);
      loadHistory();
      window.location.reload();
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

  const pendingCount = products.filter(p => p.verification_status !== 'Verified').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Policy Updates (Admin)</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Edit lender policies, update application links and mark verification status. Every change
          is logged with its old and new value.
        </p>
      </div>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-foreground">{products.length}</div>
            <div className="text-xs text-muted-foreground">Total policies</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-[#16875D] dark:text-[#2DBF91]">{products.length - pendingCount}</div>
            <div className="text-xs text-muted-foreground">Verified</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-amber-600">{pendingCount}</div>
            <div className="text-xs text-muted-foreground">Pending verification</div>
          </CardContent>
        </Card>
      </div>

      <BankVerificationCentre />

      <Card>
        <CardHeader>
          <CardTitle>Edit a Lender Policy</CardTitle>
          <CardDescription>Select a lender, then the product policy to edit</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Lender</Label>
              <Select
                value={lenderId}
                onValueChange={v => {
                  setLenderId(v);
                  setSelectedProductId(null);
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All lenders</SelectItem>
                  {lenders.map(l => (
                    <SelectItem key={l.id} value={l.id}>
                      {(l.brand_name || l.legal_name) + ' — ' + l.category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Product Policy</Label>
              <Select
                value={selectedProductId || undefined}
                onValueChange={v => setSelectedProductId(v)}
                disabled={productOptions.length === 0}
              >
                <SelectTrigger><SelectValue placeholder={loading ? 'Loading...' : 'Select a policy'} /></SelectTrigger>
                <SelectContent>
                  {productOptions.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {(lenders.find(l => l.id === p.lender_id)?.brand_name ||
                        lenders.find(l => l.id === p.lender_id)?.legal_name ||
                        'Lender') + ' — ' + p.product_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selected && selectedLender ? (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-foreground">
                    {selectedLender.brand_name || selectedLender.legal_name} — {selected.product_name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {selectedLender.legal_name}
                    {selectedLender.rbi_status ? ` · ${selectedLender.rbi_status}` : ''} ·
                    Last verified: {selected.last_verified_at || 'never'} · Source: {selected.data_source || 'Needs Verification'}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant="outline"
                    className={selected.verification_status === 'Verified'
                      ? 'border-emerald-200 bg-emerald-50 text-[#16875D] dark:text-[#2DBF91]'
                      : 'border-amber-200 bg-amber-50 text-amber-700'}
                  >
                    {selected.verification_status || 'Needs Verification'}
                  </Badge>
                  {selectedLender.website ? (
                    <a
                      href={selectedLender.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      Lender website <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(FIELD_LABELS).map(([field, label]) => (
                  <div key={field}>
                    <Label htmlFor={`f-${field}`}>{label}</Label>
                    {field === 'product_name' ? (
                      <Select
                        value={draft[field] || undefined}
                        onValueChange={v => setDraft(d => ({ ...d, [field]: v }))}
                      >
                        <SelectTrigger id={`f-${field}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PRODUCT_OPTIONS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : field === 'verification_status' ? (
                      <Select
                        value={draft[field] || 'Needs Verification'}
                        onValueChange={v => setDraft(d => ({ ...d, [field]: v }))}
                      >
                        <SelectTrigger id={`f-${field}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Verified">Verified</SelectItem>
                          <SelectItem value="Needs Verification">Needs Verification</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id={`f-${field}`}
                        type={NUMERIC_FIELDS.has(field) ? 'number' : 'text'}
                        value={draft[field] || ''}
                        onChange={e => setDraft(d => ({ ...d, [field]: e.target.value }))}
                        placeholder={NUMERIC_FIELDS.has(field) ? 'Not Disclosed' : '—'}
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end border-t pt-3">
                <Button onClick={save} disabled={saving} className="bg-primary text-white hover:bg-primary/90">
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                  Save Changes
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change History</CardTitle>
          <CardDescription>Most recent 50 policy changes, newest first</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No policy changes recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>When</TableHead>
                    <TableHead>Lender</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Field</TableHead>
                    <TableHead>Old Value</TableHead>
                    <TableHead>New Value</TableHead>
                    <TableHead>Changed By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map(h => (
                    <TableRow key={h.id}>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {new Date(h.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{h.lender_name}</TableCell>
                      <TableCell className="text-sm">{h.product_name}</TableCell>
                      <TableCell className="text-sm">{h.field_name}</TableCell>
                      <TableCell className="max-w-48 truncate text-sm text-muted-foreground">{h.old_value || '—'}</TableCell>
                      <TableCell className="max-w-48 truncate text-sm font-medium">{h.new_value || '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{h.changed_by || 'admin'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
