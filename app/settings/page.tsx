'use client';

import { useEffect, useState } from 'react';
import { Database, Info, Scale, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { getSupabase, isDbConfigured } from '@/lib/supabase';
import { DEFAULT_WEIGHTS } from '@/lib/forecasting';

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

export default function SettingsPage() {
  const { toast } = useToast();
  const [weights, setWeights] = useState<typeof DEFAULT_WEIGHTS>(DEFAULT_WEIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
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
            <Scale className="h-5 w-5 text-emerald-600" /> Suitability Score Weights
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
            <span className={`text-sm font-bold ${Math.abs(total - 1) <= 0.001 ? 'text-emerald-700' : 'text-red-600'}`}>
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
            <Database className="h-5 w-5 text-emerald-600" /> Data & Compliance Notes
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
