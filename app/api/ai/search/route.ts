import { NextResponse } from 'next/server';
import { generateStructuredJson, sanitizeForAiPrompt } from '@/lib/ai-server';
import { sanitizeNlSearchFilterSpec } from '@/lib/ai-deterministic';
import type {
  NlSearchApplicationRow,
  NlSearchFilterSpec,
  NlSearchLeadRow,
  NlSearchResult,
} from '@/lib/ai-types';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function periodStartDate(period: NlSearchFilterSpec['created_period']): { from?: string; to?: string } {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (period === 'today') return { from: iso(now) };
  if (period === 'this_week') {
    const d = new Date(now);
    const diff = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diff);
    return { from: iso(d) };
  }
  if (period === 'this_month') {
    return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01` };
  }
  if (period === 'last_month') {
    const firstLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastLast = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: iso(firstLast), to: iso(lastLast) };
  }
  return {};
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);
  const sb = createUserSupabase(session.sb_at);
  if (!sb) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const query = typeof body?.query === 'string' ? sanitizeForAiPrompt(body.query, 240) : '';
  if (query.length < 3) {
    return NextResponse.json({ error: 'Enter a search query (at least 3 characters).' }, { status: 400 });
  }

  // Convert natural language ONLY into a strictly allow-listed JSON filter spec (never raw SQL!)
  const aiRes = await generateStructuredJson<{
    interpreted_summary: string;
    filters: {
      entity: 'leads' | 'applications';
      created_period?: 'today' | 'this_week' | 'this_month' | 'last_month' | 'all' | null;
      priority?: 'Hot' | 'Warm' | 'Cold' | 'Urgent' | null;
      loan_category?: string | null;
      status?: string | null;
      pending_documents?: boolean | null;
      assigned_to_me?: boolean | null;
      pending_days_gt?: number | null;
      followups_due?: 'today' | 'overdue' | 'upcoming' | null;
      search_text?: string | null;
      limit?: number | null;
    };
  }>({
    thinkingLevel: 'minimal',
    systemInstruction: `Convert a Vidhata Finance CRM natural-language search into a safe structured JSON filter spec.
Allowed entity values: "leads" or "applications".
Use "applications" when the user asks about pending applications, bank login/processing, sanctions, rejections, or disbursements.
Otherwise use "leads".
Allowed priority values: Hot, Warm, Cold, Urgent.
Allowed created_period: today, this_week, this_month, last_month, all.
Allowed followups_due: today, overdue, upcoming.
Common loan_category values: Home Loan, Personal Loan, Business Loan, Loan Against Property, MSME Loan, Working Capital Loan, Mortgage Loan, Loan Balance Transfer.
If user asks "assigned to me" or "my leads", set assigned_to_me: true.
If user asks for pending documents, set pending_documents: true.
If user asks about applications pending more than N days, set pending_days_gt: N.
Do not invent filters the user did not ask for.`,
    prompt: `User search query: "${query}"`,
    schema: {
      type: 'object',
      properties: {
        interpreted_summary: { type: 'string' },
        filters: {
          type: 'object',
          properties: {
            entity: { type: 'string', enum: ['leads', 'applications'] },
            created_period: { type: ['string', 'null'] },
            priority: { type: ['string', 'null'] },
            loan_category: { type: ['string', 'null'] },
            status: { type: ['string', 'null'] },
            pending_documents: { type: ['boolean', 'null'] },
            assigned_to_me: { type: ['boolean', 'null'] },
            pending_days_gt: { type: ['number', 'null'] },
            followups_due: { type: ['string', 'null'] },
            search_text: { type: ['string', 'null'] },
            limit: { type: ['number', 'null'] },
          },
          required: ['entity'],
        },
      },
      required: ['interpreted_summary', 'filters'],
    },
  });

  if (!aiRes.ok) {
    return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
  }

  const rawFilters = aiRes.data.filters || { entity: 'leads' as const };
  const filters = sanitizeNlSearchFilterSpec({
    entity: rawFilters.entity,
    created_period: (rawFilters.created_period || undefined) as NlSearchFilterSpec['created_period'],
    priority: (rawFilters.priority || undefined) as NlSearchFilterSpec['priority'],
    loan_category: rawFilters.loan_category || undefined,
    status: rawFilters.status || undefined,
    pending_documents: rawFilters.pending_documents === true,
    assigned_to_me: rawFilters.assigned_to_me === true,
    pending_days_gt: typeof rawFilters.pending_days_gt === 'number' ? rawFilters.pending_days_gt : undefined,
    followups_due: (rawFilters.followups_due || undefined) as NlSearchFilterSpec['followups_due'],
    search_text: rawFilters.search_text || undefined,
    limit: typeof rawFilters.limit === 'number' ? rawFilters.limit : 25,
  });

  const scopeNote = adminCaller
    ? filters.assigned_to_me
      ? 'Filtered to your assigned records (Main Admin).'
      : 'Searching all organization CRM records (Main Admin).'
    : 'Strictly scoped to records assigned to your employee account (RLS enforced).';

  const today = new Date().toISOString().slice(0, 10);

  // Load allowed leads (for both lead queries and authorization-scoping applications)
  const { data: teamData } = await sb.from('team_members').select('id, name');
  const teamMap = new Map<string, string>(
    ((teamData || []) as Array<{ id: string; name: string }>).map((t) => [t.id, t.name])
  );

  if (filters.entity === 'applications') {
    // Scope applications strictly via allowed lead IDs for employees
    let allowedLeadsQuery = sb.from('leads').select('id, customer_name, assigned_to, loan_category').eq('is_archived', false);
    if (!adminCaller || filters.assigned_to_me) {
      allowedLeadsQuery = allowedLeadsQuery.eq(
        'assigned_to',
        session.team_member_id || '00000000-0000-0000-0000-000000000000'
      );
    }
    const { data: allowedLeads, error: lErr } = await allowedLeadsQuery.limit(1000);
    if (lErr) return NextResponse.json({ error: lErr.message }, { status: 500 });

    const leadNameMap = new Map<string, string>(
      ((allowedLeads || []) as Array<{ id: string; customer_name: string }>).map((l) => [l.id, l.customer_name])
    );
    const allowedIds = Array.from(leadNameMap.keys());
    if (allowedIds.length === 0) {
      return NextResponse.json({
        query,
        interpreted_summary: aiRes.data.interpreted_summary,
        applied_filters: filters,
        entity: 'applications',
        total: 0,
        leads: [],
        applications: [],
        scope_note: scopeNote,
      } satisfies NlSearchResult);
    }

    let appQuery = sb
      .from('loan_applications')
      .select('id, lead_id, bank_name, product_name, application_status, applied_amount, disbursement_status, created_at')
      .in('lead_id', allowedIds)
      .order('created_at', { ascending: true })
      .limit(100);

    if (filters.pending_days_gt || /pending/i.test(query)) {
      appQuery = appQuery.eq('disbursement_status', 'Pending').not('application_status', 'in', '(Disbursed,Rejected)');
    }
    if (filters.status) {
      appQuery = appQuery.ilike('application_status', `%${filters.status}%`);
    }
    if (filters.loan_category) {
      appQuery = appQuery.ilike('product_name', `%${filters.loan_category}%`);
    }
    if (filters.search_text) {
      appQuery = appQuery.ilike('bank_name', `%${filters.search_text}%`);
    }

    const { data: appsData, error: appErr } = await appQuery;
    if (appErr) return NextResponse.json({ error: appErr.message }, { status: 500 });

    const nowMs = Date.now();
    let apps: NlSearchApplicationRow[] = ((appsData || []) as Array<{
      id: string;
      lead_id: string;
      bank_name: string;
      product_name: string | null;
      application_status: string;
      applied_amount: number | null;
      disbursement_status: string;
      created_at: string;
    }>).map((a) => ({
      ...a,
      customer_name: leadNameMap.get(a.lead_id) || 'Customer',
      pending_days: Math.max(0, Math.floor((nowMs - new Date(a.created_at).getTime()) / 86400000)),
    }));

    if (filters.pending_days_gt) {
      apps = apps.filter((a) => a.pending_days > (filters.pending_days_gt || 0));
    }

    const sliced = apps.slice(0, filters.limit || 25);
    return NextResponse.json({
      query,
      interpreted_summary: aiRes.data.interpreted_summary,
      applied_filters: filters,
      entity: 'applications',
      total: sliced.length,
      leads: [],
      applications: sliced,
      scope_note: scopeNote,
    } satisfies NlSearchResult);
  }

  // Lead search path (parameterized Supabase query builder)
  let leadQuery = sb
    .from('leads')
    .select(
      'id, customer_name, loan_category, required_loan_amount, priority, status, next_follow_up_date, city, assigned_to, created_at'
    )
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .limit(filters.limit || 25);

  if (!adminCaller || filters.assigned_to_me) {
    leadQuery = leadQuery.eq(
      'assigned_to',
      session.team_member_id || '00000000-0000-0000-0000-000000000000'
    );
  }

  const range = periodStartDate(filters.created_period);
  if (range.from) leadQuery = leadQuery.gte('created_at', `${range.from}T00:00:00.000Z`);
  if (range.to) leadQuery = leadQuery.lte('created_at', `${range.to}T23:59:59.999Z`);
  if (filters.priority) leadQuery = leadQuery.eq('priority', filters.priority);
  if (filters.loan_category) leadQuery = leadQuery.ilike('loan_category', `%${filters.loan_category}%`);
  if (filters.status) leadQuery = leadQuery.ilike('status', `%${filters.status}%`);
  if (filters.pending_documents) {
    leadQuery = leadQuery.eq('status', 'Documents Pending');
  }
  if (filters.followups_due === 'today') {
    leadQuery = leadQuery.eq('next_follow_up_date', today);
  } else if (filters.followups_due === 'overdue') {
    leadQuery = leadQuery.lt('next_follow_up_date', today);
  } else if (filters.followups_due === 'upcoming') {
    leadQuery = leadQuery.gt('next_follow_up_date', today);
  }
  if (filters.search_text) {
    const clean = filters.search_text.replace(/[,()*%]/g, ' ').trim();
    if (clean) {
      leadQuery = leadQuery.ilike('customer_name', `%${clean}%`);
    }
  }

  const { data: leadRows, error: leadErr } = await leadQuery;
  if (leadErr) return NextResponse.json({ error: leadErr.message }, { status: 500 });

  const leads: NlSearchLeadRow[] = ((leadRows || []) as Array<{
    id: string;
    customer_name: string;
    loan_category: string;
    required_loan_amount: number;
    priority: string;
    status: string;
    next_follow_up_date: string | null;
    city: string | null;
    assigned_to: string | null;
    created_at: string;
  }>).map((l) => ({
    id: l.id,
    customer_name: l.customer_name,
    loan_category: l.loan_category,
    required_loan_amount: Number(l.required_loan_amount || 0),
    priority: l.priority,
    status: l.status,
    next_follow_up_date: l.next_follow_up_date,
    city: l.city,
    assigned_name: l.assigned_to ? teamMap.get(l.assigned_to) || null : null,
    created_at: l.created_at,
  }));

  return NextResponse.json({
    query,
    interpreted_summary: aiRes.data.interpreted_summary,
    applied_filters: filters,
    entity: 'leads',
    total: leads.length,
    leads,
    applications: [],
    scope_note: scopeNote,
  } satisfies NlSearchResult);
}
