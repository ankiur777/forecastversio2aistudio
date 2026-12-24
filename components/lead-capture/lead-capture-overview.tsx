'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Globe, Loader2, Plug, RefreshCw, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/lib/auth-context';

type Stats = {
  total_auto: number;
  website: number;
  facebook: number;
  instagram: number;
  google: number;
  whatsapp: number;
  partner: number;
  unassigned: number;
  duplicates: number;
  failed_events: number;
};

export function LeadCaptureOverview() {
  const { user, apiFetch } = useAuth();
  const isOwner = user?.role === 'Super Admin';
  const [source, setSource] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [stats, setStats] = useState<Stats>({
    total_auto: 0, website: 0, facebook: 0, instagram: 0, google: 0,
    whatsapp: 0, partner: 0, unassigned: 0, duplicates: 0, failed_events: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (source !== 'all') qs.set('source', source);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await apiFetch(`/api/lead-integrations/stats?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setStats(d.stats || stats);
        setMigrationPending(Boolean(d.migration_pending));
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiFetch, source, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const cards = [
    { label: 'Auto-Captured', value: stats.total_auto, accent: 'text-foreground' },
    { label: 'Website', value: stats.website, accent: 'text-[#0B3D2E] dark:text-[#2DBF91]' },
    { label: 'Facebook', value: stats.facebook, accent: 'text-foreground' },
    { label: 'Instagram', value: stats.instagram, accent: 'text-foreground' },
    { label: 'Google Ads', value: stats.google, accent: 'text-[#16875D] dark:text-[#2DBF91]' },
    { label: 'WhatsApp', value: stats.whatsapp, accent: 'text-[#16875D] dark:text-[#2DBF91]' },
    { label: 'Partner / DSA', value: stats.partner, accent: 'text-foreground' },
    { label: 'Unassigned', value: stats.unassigned, accent: stats.unassigned > 0 ? 'text-[#D99A32]' : 'text-foreground' },
    { label: 'Duplicates', value: stats.duplicates, accent: stats.duplicates > 0 ? 'text-[#D99A32]' : 'text-foreground' },
    { label: 'Failed Webhooks', value: stats.failed_events, accent: stats.failed_events > 0 ? 'text-[#D95353]' : 'text-foreground' },
  ];

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Globe className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
            <span>Automatic Lead Capture Overview</span>
            {migrationPending ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#D99A32]/30 bg-[#D99A32]/10 px-2 py-0.5 text-[10px] font-medium text-[#8F6012] dark:text-[#F0C87A]">
                <AlertTriangle className="h-3 w-3" /> Migration pending
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#16875D]/20 bg-[#E5F7F0] px-2 py-0.5 text-[10px] font-medium text-[#0B3D2E] dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]">
                <CheckCircle2 className="h-3 w-3" /> Live
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="website">Website / Landing</SelectItem>
                <SelectItem value="facebook">Facebook Ads</SelectItem>
                <SelectItem value="instagram">Instagram Ads</SelectItem>
                <SelectItem value="google">Google Ads</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="partner">Partner / DSA</SelectItem>
              </SelectContent>
            </Select>
            <Input type="date" className="h-8 w-36 text-xs" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <Input type="date" className="h-8 w-36 text-xs" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            <Button size="sm" variant="ghost" className="h-8 px-2" onClick={load} aria-label="Refresh capture stats">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            {isOwner ? (
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/lead-integrations"><Plug className="mr-1 h-3 w-3" /> Integrations</Link>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-10">
          {cards.map((c) => (
            <div key={c.label} className="rounded-lg border border-border bg-background px-2.5 py-2">
              <div className="truncate text-[10px] font-medium text-muted-foreground">{c.label}</div>
              <div className={`font-mono text-lg font-semibold tabular-nums leading-tight ${c.accent}`}>
                {loading ? <Loader2 className="mt-1 h-3.5 w-3.5 animate-spin text-muted-foreground" /> : c.value}
              </div>
            </div>
          ))}
        </div>

        {!isOwner ? (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Users className="h-3 w-3" /> Showing counts for leads assigned to you.
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
