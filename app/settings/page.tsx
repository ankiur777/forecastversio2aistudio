'use client';

import { useEffect, useState } from 'react';
import { Clock, Database, FileCheck2, Info, Plus, RotateCcw, Scale, ShieldCheck, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { getSupabase, isDbConfigured } from '@/lib/supabase';
import { RequireAuth } from '@/components/auth-guard';
import { DEFAULT_WEIGHTS } from '@/lib/forecasting';
import {
  CHECKLIST_LOAN_CATEGORIES,
  DEFAULT_DOCUMENT_CHECKLISTS,
  DEFAULT_RETENTION_POLICY,
  loadDocumentChecklists,
  loadRetentionPolicy,
  saveDocumentChecklists,
  saveRetentionPolicy,
  type DocumentChecklistsConfig,
  type DocumentRetentionPolicy,
} from '@/lib/document-extraction';

const PRESETS: Record<string, typeof DEFAULT_WEIGHTS> = {
  'Balanced (default)': DEFAULT_WEIGHTS,
  'Credit-first': { ...DEFAULT_WEIGHTS, eligibility: 0.3, credit: 0.25, rate: 0.1, repayment: 0.2 },
  'Rate-first': { ...DEFAULT_WEIGHTS, rate: 0.2, eligibility: 0.3, credit: 0.15 },
  'Capacity-first': { ...DEFAULT_WEIGHTS, repayment: 0.3, eligibility: 0.3, credit: 0.1 },
};

const WEIGHT_LABELS: Record<keyof typeof DEFAULT_WEIGHTS, string> = {
  eligibility: 'Eligibility compatibility',
  repayment: 'Income & repayment capacity',
  credit: 'Credit profile compatibility',
  amountTenure: 'Loan amount & tenure fit',
  geographic: 'Geographic compatibility',
  rate: 'Interest rate & charges',
};

type StoredWeights = Partial<typeof DEFAULT_WEIGHTS>;

function SettingsInner() {
  const { toast } = useToast();
  const [weights, setWeights] = useState<typeof DEFAULT_WEIGHTS>(DEFAULT_WEIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Admin-configurable document checklists & retention policy
  const [checklists, setChecklists] = useState<DocumentChecklistsConfig>(DEFAULT_DOCUMENT_CHECKLISTS);
  const [activeCategory, setActiveCategory] = useState<string>(CHECKLIST_LOAN_CATEGORIES[0]);
  const [newMandatoryDoc, setNewMandatoryDoc] = useState('');
  const [newOptionalDoc, setNewOptionalDoc] = useState('');
  const [savingChecklists, setSavingChecklists] = useState(false);
  const [checklistNotice, setChecklistNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [retention, setRetention] = useState<DocumentRetentionPolicy>(DEFAULT_RETENTION_POLICY);
  const [savingRetention, setSavingRetention] = useState(false);
  const [retentionNotice, setRetentionNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const [loadedChecklists, loadedRetention] = await Promise.all([
        loadDocumentChecklists(),
        loadRetentionPolicy(),
      ]);
      setChecklists(loadedChecklists);
      setRetention(loadedRetention);

      if (!supabase) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'score_weights')
        .maybeSingle();
      if (data?.value) {
        const w = data.value as StoredWeights;
        setWeights({
          eligibility: w.eligibility ?? DEFAULT_WEIGHTS.eligibility,
          repayment: w.repayment ?? DEFAULT_WEIGHTS.repayment,
          credit: w.credit ?? DEFAULT_WEIGHTS.credit,
          amountTenure: w.amountTenure ?? DEFAULT_WEIGHTS.amountTenure,
          geographic: w.geographic ?? DEFAULT_WEIGHTS.geographic,
          rate: w.rate ?? DEFAULT_WEIGHTS.rate,
        });
      }
      setLoading(false);
    })();
  }, []);

  function addChecklistItem(kind: 'mandatory' | 'optional') {
    const raw = (kind === 'mandatory' ? newMandatoryDoc : newOptionalDoc).trim();
    if (!raw) return;
    setChecklists(prev => {
      const curr = prev[activeCategory] || { mandatory: [], optional: [] };
      if (curr[kind].includes(raw)) return prev;
      return {
        ...prev,
        [activeCategory]: {
          ...curr,
          [kind]: [...curr[kind], raw],
        },
      };
    });
    if (kind === 'mandatory') setNewMandatoryDoc('');
    else setNewOptionalDoc('');
    setChecklistNotice(null);
  }

  function removeChecklistItem(kind: 'mandatory' | 'optional', item: string) {
    setChecklists(prev => {
      const curr = prev[activeCategory] || { mandatory: [], optional: [] };
      return {
        ...prev,
        [activeCategory]: {
          ...curr,
          [kind]: curr[kind].filter(x => x !== item),
        },
      };
    });
    setChecklistNotice(null);
  }

  function moveChecklistItem(from: 'mandatory' | 'optional', item: string) {
    const to = from === 'mandatory' ? 'optional' : 'mandatory';
    setChecklists(prev => {
      const curr = prev[activeCategory] || { mandatory: [], optional: [] };
      return {
        ...prev,
        [activeCategory]: {
          ...curr,
          [from]: curr[from].filter(x => x !== item),
          [to]: curr[to].includes(item) ? curr[to] : [...curr[to], item],
        },
      };
    });
    setChecklistNotice(null);
  }

  async function saveChecklists() {
    setSavingChecklists(true);
    setChecklistNotice(null);
    try {
      await saveDocumentChecklists(checklists);
      setChecklistNotice({ tone: 'ok', text: 'Document checklists saved and active for new uploads.' });
      toast({ title: 'Checklists saved', description: 'Document requirements updated.' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to save checklists';
      setChecklistNotice({ tone: 'err', text: msg });
      toast({ title: 'Save failed', description: msg, variant: 'destructive' });
    } finally {
      setSavingChecklists(false);
    }
  }

  async function saveRetention() {
    setSavingRetention(true);
    setRetentionNotice(null);
    try {
      const normalized: DocumentRetentionPolicy = {
        retention_days: Math.max(1, Math.min(3650, Math.round(Number(retention.retention_days) || 90))),
        auto_delete_notice: retention.auto_delete_notice.trim() || DEFAULT_RETENTION_POLICY.auto_delete_notice,
      };
      await saveRetentionPolicy(normalized);
      setRetention(normalized);
      setRetentionNotice({ tone: 'ok', text: 'Retention policy saved.' });
      toast({ title: 'Retention policy saved' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to save retention policy';
      setRetentionNotice({ tone: 'err', text: msg });
      toast({ title: 'Save failed', description: msg, variant: 'destructive' });
    } finally {
      setSavingRetention(false);
    }
  }

  const total = Object.values(weights).reduce((s, v) => s + v, 0);

  async function save() {
    if (Math.abs(total - 1) > 0.001) {
      toast({
        title: 'Weights must add up to 100%',
        description: `Current total: ${Math.round(total * 100)}%. Adjust the values and try again.`,
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Database not configured');
      const { error } = await supabase
        .from('app_settings')
        .upsert(
          { key: 'score_weights', value: weights, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) throw new Error(error.message);
      toast({ title: 'Settings saved', description: 'Scoring weights updated for future forecasts.' });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure the suitability scoring weights used by the forecasting engine.
        </p>
      </div>

      {!isDbConfigured() ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="flex items-start gap-3 py-4 text-sm text-amber-800">
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
            The database connection is not configured in this environment, so saving settings is
            disabled. Forecasting still works with the default weights.
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Suitability Score Weights
          </CardTitle>
          <CardDescription>
            Each criterion is scored 0–100 and multiplied by its weight. Weights must total 100%.
            Saved weights apply to new forecasts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {Object.keys(PRESETS).map(name => (
              <Button
                key={name}
                size="sm"
                variant="outline"
                onClick={() => setWeights({ ...PRESETS[name] })}
              >
                {name}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(WEIGHT_LABELS) as (keyof typeof DEFAULT_WEIGHTS)[]).map(k => (
              <div key={k}>
                <Label htmlFor={`w-${k}`}>{WEIGHT_LABELS[k]}</Label>
                <Input
                  id={`w-${k}`}
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(weights[k] * 100)}
                  onChange={e => {
                    const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    setWeights(w => ({ ...w, [k]: pct / 100 }));
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm font-medium">Total weight</span>
            <span className={`text-sm font-bold ${Math.abs(total - 1) <= 0.001 ? 'text-[#16875D] dark:text-[#2DBF91]' : 'text-red-600'}`}>
              {Math.round(total * 100)}%
            </span>
          </div>

          <Button onClick={save} disabled={saving || loading} className="bg-primary text-white hover:bg-primary/90">
            <ShieldCheck className="mr-2 h-4 w-4" /> Save Settings
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Document Checklists by Loan Category
          </CardTitle>
          <CardDescription>
            Configure mandatory and optional documents shown during AI Document Upload &amp; Auto-Fill. These checklists are indicative and should match your lender requirements.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={activeCategory} onValueChange={setActiveCategory}>
            <TabsList className="flex-wrap">
              {CHECKLIST_LOAN_CATEGORIES.map(cat => (
                <TabsTrigger key={cat} value={cat}>
                  {cat}
                </TabsTrigger>
              ))}
            </TabsList>

            {CHECKLIST_LOAN_CATEGORIES.map(cat => {
              const cfg = checklists[cat] || DEFAULT_DOCUMENT_CHECKLISTS[cat];
              return (
                <TabsContent key={cat} value={cat} className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="space-y-3 rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">Mandatory Documents</span>
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                        {cfg.mandatory.length}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      {cfg.mandatory.map(doc => (
                        <div key={doc} className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
                          <span className="text-foreground">{doc}</span>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[10px] text-slate-600"
                              onClick={() => moveChecklistItem('mandatory', doc)}
                            >
                              Make Optional
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 w-6 p-0 text-red-600 hover:bg-red-50"
                              onClick={() => removeChecklistItem('mandatory', doc)}
                              aria-label={`Remove ${doc}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={newMandatoryDoc}
                        onChange={e => setNewMandatoryDoc(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addChecklistItem('mandatory'))}
                        placeholder="Add mandatory document..."
                        className="h-8 text-xs"
                      />
                      <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => addChecklistItem('mandatory')}>
                        <Plus className="mr-1 h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">Optional Documents</span>
                      <Badge variant="secondary">{cfg.optional.length}</Badge>
                    </div>
                    <div className="space-y-2">
                      {cfg.optional.map(doc => (
                        <div key={doc} className="flex items-center justify-between gap-2 rounded-md border bg-white px-2.5 py-1.5 text-xs">
                          <span className="text-slate-700">{doc}</span>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[10px] text-[#16875D] dark:text-[#2DBF91]"
                              onClick={() => moveChecklistItem('optional', doc)}
                            >
                              Make Mandatory
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 w-6 p-0 text-red-600 hover:bg-red-50"
                              onClick={() => removeChecklistItem('optional', doc)}
                              aria-label={`Remove ${doc}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={newOptionalDoc}
                        onChange={e => setNewOptionalDoc(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addChecklistItem('optional'))}
                        placeholder="Add optional document..."
                        className="h-8 text-xs"
                      />
                      <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => addChecklistItem('optional')}>
                        <Plus className="mr-1 h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>

          {checklistNotice ? (
            <p className={`text-xs font-medium ${checklistNotice.tone === 'ok' ? 'text-[#16875D] dark:text-[#2DBF91]' : 'text-red-600'}`}>
              {checklistNotice.text}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button onClick={saveChecklists} disabled={savingChecklists || loading} className="bg-primary text-white hover:bg-primary/90">
              <ShieldCheck className="mr-2 h-4 w-4" /> {savingChecklists ? 'Saving...' : 'Save Document Checklists'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setChecklists({
                  ...checklists,
                  [activeCategory]: {
                    mandatory: [...DEFAULT_DOCUMENT_CHECKLISTS[activeCategory].mandatory],
                    optional: [...DEFAULT_DOCUMENT_CHECKLISTS[activeCategory].optional],
                  },
                });
                setChecklistNotice(null);
              }}
            >
              <RotateCcw className="mr-2 h-4 w-4" /> Reset {activeCategory} to Default
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Document Retention &amp; Privacy Notice
          </CardTitle>
          <CardDescription>
            Displayed alongside the customer consent checkbox before document upload and extraction.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <Label htmlFor="retention-days">Retention Period (days)</Label>
              <Input
                id="retention-days"
                type="number"
                min={1}
                max={3650}
                value={retention.retention_days}
                onChange={e =>
                  setRetention(r => ({
                    ...r,
                    retention_days: Number(e.target.value) || 0,
                  }))
                }
              />
            </div>
            <div className="sm:col-span-3">
              <Label htmlFor="retention-notice">Consent &amp; Retention Notice</Label>
              <Textarea
                id="retention-notice"
                rows={2}
                value={retention.auto_delete_notice}
                onChange={e => setRetention(r => ({ ...r, auto_delete_notice: e.target.value }))}
              />
            </div>
          </div>

          {retentionNotice ? (
            <p className={`text-xs font-medium ${retentionNotice.tone === 'ok' ? 'text-[#16875D] dark:text-[#2DBF91]' : 'text-red-600'}`}>
              {retentionNotice.text}
            </p>
          ) : null}

          <Button onClick={saveRetention} disabled={savingRetention || loading} className="bg-primary text-white hover:bg-primary/90">
            <ShieldCheck className="mr-2 h-4 w-4" /> {savingRetention ? 'Saving...' : 'Save Retention Policy'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /> Data & Compliance Notes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Lender policy data is stored in a row-level-security protected database. Customer
            information entered in forecasts is used solely for eligibility matching on the
            agent&apos;s instruction and with the customer&apos;s consent.
          </p>
          <p>
            Approval probability is intentionally not shown: the engine reports published-criteria
            suitability only. A validated approval model will require historical outcome data
            (Phase 3).
          </p>
          <p>
            Application links point to official lender websites only. Where no verified URL exists,
            the app shows &ldquo;Application link unavailable&rdquo; rather than guessing.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <RequireAuth adminOnly>
      <SettingsInner />
    </RequireAuth>
  );
}
