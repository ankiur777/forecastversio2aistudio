import { NextResponse } from 'next/server';
import {
  buildAiCacheKey,
  generateStructuredJson,
  readAiCache,
  writeAiCache,
} from '@/lib/ai-server';
import type { BusinessSummaryResult, SalesAnalysisItem, SalesAnalysisResult } from '@/lib/ai-types';
import { loadAnalyticsPayload, parseAnalyticsFilters } from '@/lib/analytics-data';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || (body.action !== 'business' && body.action !== 'sales')) {
    return NextResponse.json({ error: 'Specify action as "business" or "sales".' }, { status: 400 });
  }

  const action = body.action as 'business' | 'sales';
  const forceRefresh = body.refresh === true;
  const queryUrl = new URL(req.url);
  if (typeof body.preset === 'string') queryUrl.searchParams.set('preset', body.preset);
  if (typeof body.from === 'string') queryUrl.searchParams.set('from', body.from);
  if (typeof body.to === 'string') queryUrl.searchParams.set('to', body.to);
  if (typeof body.bank === 'string') queryUrl.searchParams.set('bank', body.bank);
  if (typeof body.employee === 'string') queryUrl.searchParams.set('employee', body.employee);
  if (typeof body.category === 'string') queryUrl.searchParams.set('category', body.category);

  // Reuse existing permission-aware Reports & Analytics loader (strictly role-scoped!)
  const filters = parseAnalyticsFilters(queryUrl);
  const loaded = await loadAnalyticsPayload(session, filters);
  if (loaded.error || !loaded.data) {
    return NextResponse.json({ error: loaded.error || 'Could not load analytics data.' }, { status: loaded.status || 400 });
  }
  const d = loaded.data;
  const rangeLabel = `${d.range.from} to ${d.range.to}`;

  // ---------------------------------------------------------------------------
  // 7. AI BUSINESS PERFORMANCE SUMMARIES
  // ---------------------------------------------------------------------------
  if (action === 'business') {
    const compactPayload = {
      role_scope: d.is_admin ? 'organization' : 'own_records_only',
      range: rangeLabel,
      overview: d.overview,
      commissions: d.commissions,
      pending_count: d.pending?.length ?? 0,
      critical_pending: (d.pending || []).filter((p) => p.severity === 'critical').length,
      monthly_trend: (d.monthly || []).slice(-6),
      top_banks: (d.banks || []).slice(0, 5),
      top_rejections: (d.rejections?.by_reason || []).slice(0, 4),
    };

    const cacheKey = buildAiCacheKey(['ai_business_summary', session.uid, session.role, compactPayload]);
    if (!forceRefresh) {
      const cached = readAiCache<BusinessSummaryResult>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }

    const aiRes = await generateStructuredJson<{
      executive_summary: string;
      highlights: {
        leads_and_conversions: string;
        applications_and_disbursements: string;
        revenue_and_commissions: string;
        pending_applications: string;
        business_growth: string;
      };
      important_issues: string[];
      suggested_actions: string[];
    }>({
      systemInstruction:
        'You write concise, factual business performance summaries for Vidhata Finance from Reports & Analytics aggregates. Use ONLY numbers in the JSON input. Never invent growth rates, targets, or revenue figures. If data is zero/empty or hidden for employee scope, state that plainly.',
      prompt: `Generate a structured business performance summary for ${rangeLabel}:\n${JSON.stringify(compactPayload)}`,
      schema: {
        type: 'object',
        properties: {
          executive_summary: { type: 'string' },
          highlights: {
            type: 'object',
            properties: {
              leads_and_conversions: { type: 'string' },
              applications_and_disbursements: { type: 'string' },
              revenue_and_commissions: { type: 'string' },
              pending_applications: { type: 'string' },
              business_growth: { type: 'string' },
            },
            required: [
              'leads_and_conversions',
              'applications_and_disbursements',
              'revenue_and_commissions',
              'pending_applications',
              'business_growth',
            ],
          },
          important_issues: { type: 'array', items: { type: 'string' } },
          suggested_actions: { type: 'array', items: { type: 'string' } },
        },
        required: ['executive_summary', 'highlights', 'important_issues', 'suggested_actions'],
      },
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
    }

    const payload: BusinessSummaryResult = {
      generated_at: new Date().toISOString(),
      cached: false,
      range_label: rangeLabel,
      executive_summary: aiRes.data.executive_summary,
      highlights: aiRes.data.highlights,
      important_issues: (aiRes.data.important_issues || []).slice(0, 5),
      suggested_actions: (aiRes.data.suggested_actions || []).slice(0, 5),
    };
    writeAiCache(cacheKey, payload);
    return NextResponse.json(payload);
  }

  // ---------------------------------------------------------------------------
  // 8. AI SALES PERFORMANCE ANALYSIS (actual DB records, strictly role-scoped)
  // ---------------------------------------------------------------------------
  const employees = d.employees || [];
  if (employees.length === 0) {
    return NextResponse.json({
      generated_at: new Date().toISOString(),
      cached: false,
      range_label: rangeLabel,
      team_summary: 'No employee sales records were found for the selected date range.',
      top_insights: [],
      employees: [],
      recommended_coaching_actions: [],
    } satisfies SalesAnalysisResult);
  }

  const compactSales = employees.slice(0, 20).map((e) => ({
    id: e.id,
    name: e.name,
    role: e.role,
    leads_assigned: e.leads_assigned,
    qualified_leads: e.qualified_leads,
    applications: e.applications,
    sanctions: e.sanctions,
    disbursements: e.disbursements,
    disbursement_amount: e.disbursement_amount,
    conversion_rate: e.conversion_rate,
    monthly_target: e.monthly_target,
    target_achievement_pct: e.monthly_target > 0 ? e.target_achievement_pct : null,
    calls_made: e.calls_made,
    commission_generated: e.commission_generated,
  }));

  const cacheKey = buildAiCacheKey(['ai_sales_analysis', session.uid, session.role, rangeLabel, compactSales]);
  if (!forceRefresh) {
    const cached = readAiCache<SalesAnalysisResult>(cacheKey);
    if (cached) return NextResponse.json({ ...cached, cached: true });
  }

  const aiRes = await generateStructuredJson<{
    team_summary: string;
    top_insights: string[];
    employee_notes: Array<{
      id: string;
      followup_efficiency_note: string;
      strength: string;
      improvement_area: string;
    }>;
    recommended_coaching_actions: string[];
  }>({
    systemInstruction:
      'You are an objective sales performance analyst for Vidhata Finance. Use ONLY the actual employee CRM metrics supplied. Never invent numbers, rankings not supported by data, or dummy records. Keep feedback constructive and concise.',
    prompt: `Analyze employee sales performance for ${rangeLabel} (scope: ${d.is_admin ? 'full team' : 'self only'}):\n${JSON.stringify(compactSales)}`,
    schema: {
      type: 'object',
      properties: {
        team_summary: { type: 'string' },
        top_insights: { type: 'array', items: { type: 'string' } },
        employee_notes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              followup_efficiency_note: { type: 'string' },
              strength: { type: 'string' },
              improvement_area: { type: 'string' },
            },
            required: ['id', 'followup_efficiency_note', 'strength', 'improvement_area'],
          },
        },
        recommended_coaching_actions: { type: 'array', items: { type: 'string' } },
      },
      required: ['team_summary', 'top_insights', 'employee_notes', 'recommended_coaching_actions'],
    },
  });

  if (!aiRes.ok) {
    return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
  }

  const noteMap = new Map(aiRes.data.employee_notes.map((n) => [n.id, n]));
  const items: SalesAnalysisItem[] = compactSales.map((e) => {
    const note = noteMap.get(e.id);
    const appConv = e.leads_assigned > 0 ? Math.round((e.applications / e.leads_assigned) * 1000) / 10 : 0;
    return {
      employee_id: e.id,
      employee_name: e.name,
      role: e.role,
      leads_assigned: e.leads_assigned,
      lead_conversion_pct: e.conversion_rate,
      applications: e.applications,
      disbursements: e.disbursements,
      disbursement_amount: e.disbursement_amount,
      monthly_target: e.monthly_target,
      target_achievement_pct: e.target_achievement_pct,
      followup_efficiency_note:
        note?.followup_efficiency_note || `${e.calls_made} call(s) logged · ${appConv}% lead-to-application rate.`,
      strength: note?.strength || 'Active CRM tracking recorded.',
      improvement_area: note?.improvement_area || 'Continue consistent follow-ups and documentation.',
    };
  });

  const payload: SalesAnalysisResult = {
    generated_at: new Date().toISOString(),
    cached: false,
    range_label: rangeLabel,
    team_summary: aiRes.data.team_summary,
    top_insights: (aiRes.data.top_insights || []).slice(0, 5),
    employees: items,
    recommended_coaching_actions: (aiRes.data.recommended_coaching_actions || []).slice(0, 5),
  };
  writeAiCache(cacheKey, payload);
  return NextResponse.json(payload);
}
