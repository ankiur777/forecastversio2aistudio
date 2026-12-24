'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  FileScan,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/lib/auth-context';
import { getSupabase } from '@/lib/supabase';
import type { LeadPrioritizationResult } from '@/lib/ai-types';
import { AiSearchBar } from './ai-search-bar';
import { AiDocumentClassifier } from './ai-document-classifier';
import { AiLeadActions } from './ai-lead-actions';
import { AiReportsPanel } from './ai-reports-panel';

type SimpleLead = { id: string; customer_name: string; loan_category: string; status: string };

const PRIORITY_BADGE: Record<string, string> = {
  Hot: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300',
  Warm: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300',
  Cold: 'bg-muted text-slate-700 border-border dark:bg-slate-800 dark:text-slate-300',
};

export function AiAssistantHub({ defaultTab = 'search' }: { defaultTab?: string }) {
  const { user, apiFetch } = useAuth();
  const isAdmin = user?.role === 'Super Admin';
  const [leads, setLeads] = useState<SimpleLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [priorityData, setPriorityData] = useState<LeadPrioritizationResult | null>(null);
  const [loadingPriority, setLoadingPriority] = useState(false);
  const [priorityError, setPriorityError] = useState<string | null>(null);

  const loadLeads = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    let q = sb
      .from('leads')
      .select('id, customer_name, loan_category, status')
      .eq('is_archived', false)
      .order('updated_at', { ascending: false })
      .limit(50);
    if (!isAdmin && user?.team_member_id) {
      q = q.eq('assigned_to', user.team_member_id);
    }
    const { data } = await q;
    if (data && data.length > 0) {
      const list = data as SimpleLead[];
      setLeads(list);
      setSelectedLeadId((prev) => prev || list[0].id);
    }
  }, [isAdmin, user?.team_member_id]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  async function runPrioritization() {
    setLoadingPriority(true);
    setPriorityError(null);
    try {
      const res = await apiFetch('/api/ai/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'prioritize', limit: 20 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPriorityError(json?.error || 'Could not prioritize leads.');
        return;
      }
      setPriorityData(json as LeadPrioritizationResult);
    } catch {
      setPriorityError('Network error running lead prioritization.');
    } finally {
      setLoadingPriority(false);
    }
  }

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <Sparkles className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" />
          AI Assistant
        </h1>
        <p className="text-sm text-muted-foreground">
          Nine on-demand AI workflows layered over your live CRM, lender database, document OCR, and Reports &amp; Analytics. Server-side processing with sensitive ID masking and role-based access.
        </p>
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto w-max flex-nowrap gap-1">
            <TabsTrigger value="search" className="text-xs"><Search className="mr-1.5 h-3.5 w-3.5" />Smart Search</TabsTrigger>
            <TabsTrigger value="leads" className="text-xs"><Target className="mr-1.5 h-3.5 w-3.5" />Lead Priority</TabsTrigger>
            <TabsTrigger value="copilot" className="text-xs"><MessageSquare className="mr-1.5 h-3.5 w-3.5" />Customer Copilot</TabsTrigger>
            <TabsTrigger value="documents" className="text-xs"><FileScan className="mr-1.5 h-3.5 w-3.5" />Document OCR</TabsTrigger>
            <TabsTrigger value="reports" className="text-xs"><BarChart3 className="mr-1.5 h-3.5 w-3.5" />Business &amp; Sales</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="search">
          <AiSearchBar />
        </TabsContent>

        <TabsContent value="leads">
          <Card className="border-border">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">AI Lead Prioritization</CardTitle>
                  <CardDescription className="text-xs">
                    Classifies recent active leads into Hot, Warm, or Cold using loan size, income, CIBIL, source, calls, documents, and follow-up history.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={runPrioritization}
                  disabled={loadingPriority}
                  className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"
                >
                  {loadingPriority ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Target className="mr-1.5 h-3.5 w-3.5" />}
                  Analyze Leads
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {priorityError ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {priorityError}
                </div>
              ) : null}

              {!priorityData && !priorityError ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Click <strong>Analyze Leads</strong> to score up to 20 active leads within your access scope. Results are cached for 5 minutes to save API usage.
                </p>
              ) : null}

              {priorityData ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 text-center dark:border-red-900/40 dark:bg-red-950/20">
                      <div className="text-[11px] font-medium text-red-700 dark:text-red-300">Hot</div>
                      <div className="font-mono text-2xl font-bold tabular-nums text-red-800 dark:text-red-200">{priorityData.counts.Hot}</div>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-center dark:border-amber-900/40 dark:bg-amber-950/20">
                      <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">Warm</div>
                      <div className="font-mono text-2xl font-bold tabular-nums text-amber-800 dark:text-amber-200">{priorityData.counts.Warm}</div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
                      <div className="text-[11px] font-medium text-muted-foreground">Cold</div>
                      <div className="font-mono text-2xl font-bold tabular-nums text-foreground">{priorityData.counts.Cold}</div>
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="p-2.5 font-medium">Lead</th>
                          <th className="p-2.5 font-medium">AI Priority</th>
                          <th className="p-2.5 font-medium">Reason</th>
                          <th className="p-2.5 font-medium">Recommended Next Action</th>
                          <th className="p-2.5 text-right font-medium">Open</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {priorityData.items.map((item) => (
                          <tr key={item.lead_id}>
                            <td className="p-2.5">
                              <div className="font-medium text-foreground">{item.customer_name}</div>
                              <div className="text-[10px] text-muted-foreground">{item.loan_category} · ₹{item.required_loan_amount.toLocaleString('en-IN')}</div>
                            </td>
                            <td className="p-2.5">
                              <Badge variant="outline" className={PRIORITY_BADGE[item.ai_priority] || ''}>
                                {item.ai_priority} ({item.score})
                              </Badge>
                            </td>
                            <td className="p-2.5 text-muted-foreground">{item.reason}</td>
                            <td className="p-2.5 text-foreground">{item.recommended_next_action}</td>
                            <td className="p-2.5 text-right">
                              <Link href={`/crm/leads/${item.lead_id}`} className="inline-flex items-center font-medium text-[#16875D] dark:text-[#2DBF91] hover:underline">
                                View <ArrowRight className="ml-1 h-3 w-3" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="copilot" className="space-y-4">
          <Card className="border-border">
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="text-xs font-medium text-foreground">Select Customer Lead:</div>
              <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                <SelectTrigger className="w-full max-w-md text-xs"><SelectValue placeholder="Choose a lead" /></SelectTrigger>
                <SelectContent>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.customer_name} · {l.loan_category} ({l.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedLead ? (
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <Link href={`/crm/leads/${selectedLead.id}`}>Open CRM Profile <ArrowRight className="ml-1 h-3 w-3" /></Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>

          {selectedLead ? (
            <AiLeadActions leadId={selectedLead.id} customerName={selectedLead.customer_name} />
          ) : (
            <Card className="border-border">
              <CardContent className="py-10 text-center text-xs text-muted-foreground">
                No accessible leads found yet. Add a lead in CRM to use Customer Enquiry Summary, Follow-up Drafts, Eligibility Assistant, and Lender Explanations.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="documents">
          <AiDocumentClassifier />
        </TabsContent>

        <TabsContent value="reports">
          <AiReportsPanel preset="month" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
