import { NextResponse } from 'next/server';
import {
  buildAiCacheKey,
  formatInrPlain,
  generateStructuredJson,
  readAiCache,
  safeNameOnly,
  sanitizeForAiPrompt,
  writeAiCache,
} from '@/lib/ai-server';
import { computeBaselineLeadPriority } from '@/lib/ai-deterministic';
import {
  FOLLOW_UP_SCENARIO_LABELS,
  type AiPriorityLevel,
  type EnquirySummaryResult,
  type FollowUpChannel,
  type FollowUpDraftResult,
  type FollowUpScenario,
  type LeadPrioritizationResult,
  type LeadPriorityItem,
} from '@/lib/ai-types';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_CHANNELS = new Set<FollowUpChannel>(['whatsapp', 'sms', 'email']);
const VALID_SCENARIOS = new Set<FollowUpScenario>([
  'first_enquiry',
  'document_reminder',
  'application_update',
  'general_followup',
  'sanction_update',
  'disbursement_communication',
]);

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
  if (!body || typeof body.action !== 'string') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const action = body.action;
  const forceRefresh = body.refresh === true;

  // ---------------------------------------------------------------------------
  // 1. AI LEAD PRIORITIZATION
  // ---------------------------------------------------------------------------
  if (action === 'prioritize') {
    const requestedLeadId = typeof body.lead_id === 'string' && UUID_RE.test(body.lead_id) ? body.lead_id : null;
    const limit = Math.max(1, Math.min(25, Number(body.limit) || 15));

    let leadsQuery = sb
      .from('leads')
      .select(
        'id, customer_name, loan_category, required_loan_amount, monthly_income, cibil_score, priority, status, lead_source, next_follow_up_date, assigned_to, created_at, updated_at'
      )
      .eq('is_archived', false)
      .order('updated_at', { ascending: false })
      .limit(requestedLeadId ? 1 : limit);

    if (requestedLeadId) {
      leadsQuery = leadsQuery.eq('id', requestedLeadId);
    }
    if (!adminCaller) {
      leadsQuery = leadsQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    }

    const { data: leadsData, error: leadsErr } = await leadsQuery;
    if (leadsErr) return NextResponse.json({ error: leadsErr.message }, { status: 500 });
    const leads = (leadsData || []) as Array<{
      id: string;
      customer_name: string;
      loan_category: string;
      required_loan_amount: number;
      monthly_income: number | null;
      cibil_score: number | null;
      priority: string;
      status: string;
      lead_source: string;
      next_follow_up_date: string | null;
      created_at: string;
      updated_at: string;
    }>;

    if (leads.length === 0) {
      return NextResponse.json({
        analyzed_at: new Date().toISOString(),
        cached: false,
        total_analyzed: 0,
        counts: { Hot: 0, Warm: 0, Cold: 0 },
        items: [],
      } satisfies LeadPrioritizationResult);
    }

    const leadIds = leads.map((l) => l.id);
    const [callsRes, docsRes, remRes] = await Promise.all([
      sb.from('call_logs').select('lead_id, outcome, interest_level').in('lead_id', leadIds),
      sb.from('customer_documents').select('lead_id').in('lead_id', leadIds),
      sb.from('follow_up_reminders').select('lead_id, status').in('lead_id', leadIds).eq('status', 'Pending'),
    ]);

    const callsByLead = new Map<string, { total: number; positive: number }>();
    for (const c of (callsRes.data || []) as Array<{ lead_id: string; outcome?: string; interest_level?: string }>) {
      const cur = callsByLead.get(c.lead_id) || { total: 0, positive: 0 };
      cur.total += 1;
      if (
        c.outcome === 'Interested' ||
        c.outcome === 'Connected' ||
        /high|interested/i.test(c.interest_level || '')
      ) {
        cur.positive += 1;
      }
      callsByLead.set(c.lead_id, cur);
    }

    const docsByLead = new Map<string, number>();
    for (const d of (docsRes.data || []) as Array<{ lead_id: string }>) {
      docsByLead.set(d.lead_id, (docsByLead.get(d.lead_id) || 0) + 1);
    }

    const remByLead = new Map<string, number>();
    for (const r of (remRes.data || []) as Array<{ lead_id: string }>) {
      remByLead.set(r.lead_id, (remByLead.get(r.lead_id) || 0) + 1);
    }

    const scored = leads.map((lead) => {
      const callStats = callsByLead.get(lead.id) || { total: 0, positive: 0 };
      const docsCount = docsByLead.get(lead.id) || 0;
      const pendingReminders = remByLead.get(lead.id) || 0;
      const baseline = computeBaselineLeadPriority({
        ...lead,
        calls_count: callStats.total,
        positive_calls_count: callStats.positive,
        docs_count: docsCount,
        pending_reminders: pendingReminders,
      });
      return { lead, callStats, docsCount, pendingReminders, baseline };
    });

    const compactInput = scored.map((s) => ({
      id: s.lead.id,
      cat: s.lead.loan_category,
      amt: Number(s.lead.required_loan_amount || 0),
      inc: s.lead.monthly_income,
      cibil: s.lead.cibil_score,
      src: s.lead.lead_source,
      st: s.lead.status,
      cur_pri: s.lead.priority,
      calls: s.callStats.total,
      pos_calls: s.callStats.positive,
      docs: s.docsCount,
      pend_fu: s.pendingReminders,
      next_fu: s.lead.next_follow_up_date,
      base_pri: s.baseline.priority,
      base_score: s.baseline.score,
    }));

    const cacheKey = buildAiCacheKey(['lead_prioritize', session.uid, session.role, compactInput]);
    if (!forceRefresh) {
      const cached = readAiCache<LeadPrioritizationResult>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }

    const aiRes = await generateStructuredJson<{
      items: Array<{
        lead_id: string;
        ai_priority: AiPriorityLevel;
        reason: string;
        recommended_next_action: string;
      }>;
    }>({
      systemInstruction:
        'You are a concise CRM lead prioritization assistant for Vidhata Finance (Indian DSA loan agency). Only use the structured facts provided — never invent customer details or guarantee loan approvals. Keep each reason under 22 words and next action under 18 words.',
      prompt: `Analyze these CRM leads and refine priority (Hot, Warm, or Cold), concise reason, and recommended next action. No personal contact details are included.\n${JSON.stringify(compactInput)}`,
      schema: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                lead_id: { type: 'string' },
                ai_priority: { type: 'string', enum: ['Hot', 'Warm', 'Cold'] },
                reason: { type: 'string' },
                recommended_next_action: { type: 'string' },
              },
              required: ['lead_id', 'ai_priority', 'reason', 'recommended_next_action'],
            },
          },
        },
        required: ['items'],
      },
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
    }

    const aiMap = new Map(aiRes.data.items.map((it) => [it.lead_id, it]));
    const counts = { Hot: 0, Warm: 0, Cold: 0 };
    const rankOrder: Record<AiPriorityLevel, number> = { Hot: 0, Warm: 1, Cold: 2 };

    const items: LeadPriorityItem[] = scored
      .map((s) => {
        const aiItem = aiMap.get(s.lead.id);
        const aiPriority: AiPriorityLevel =
          aiItem && (aiItem.ai_priority === 'Hot' || aiItem.ai_priority === 'Warm' || aiItem.ai_priority === 'Cold')
            ? aiItem.ai_priority
            : s.baseline.priority;
        counts[aiPriority] += 1;
        return {
          lead_id: s.lead.id,
          customer_name: s.lead.customer_name,
          loan_category: s.lead.loan_category,
          required_loan_amount: Number(s.lead.required_loan_amount || 0),
          current_priority: s.lead.priority,
          ai_priority: aiPriority,
          score: s.baseline.score,
          reason: sanitizeForAiPrompt(aiItem?.reason || s.baseline.signals.join('; '), 200),
          recommended_next_action: sanitizeForAiPrompt(
            aiItem?.recommended_next_action || s.baseline.fallbackAction,
            180
          ),
          signals: s.baseline.signals,
        };
      })
      .sort((a, b) => rankOrder[a.ai_priority] - rankOrder[b.ai_priority] || b.score - a.score);

    const payload: LeadPrioritizationResult = {
      analyzed_at: new Date().toISOString(),
      cached: false,
      total_analyzed: items.length,
      counts,
      items,
    };
    writeAiCache(cacheKey, payload);
    return NextResponse.json(payload);
  }

  // Shared lead lookup & authorization check for summarize + followup
  const leadId = typeof body.lead_id === 'string' ? body.lead_id : '';
  if (!UUID_RE.test(leadId)) {
    return NextResponse.json({ error: 'Select a valid customer lead.' }, { status: 400 });
  }

  let leadQuery = sb
    .from('leads')
    .select(
      'id, customer_name, loan_category, required_loan_amount, employment_type, monthly_income, cibil_score, priority, status, lead_source, city, state, next_follow_up_date, assigned_to, created_at'
    )
    .eq('id', leadId);
  if (!adminCaller) {
    leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }
  const { data: lead, error: leadErr } = await leadQuery.maybeSingle();
  if (leadErr) return NextResponse.json({ error: leadErr.message }, { status: 500 });
  if (!lead) {
    return NextResponse.json({ error: 'Customer lead not found or not accessible.' }, { status: 404 });
  }

  const [callsRes, meetRes, notesRes, remRes, docsRes, appsRes] = await Promise.all([
    sb.from('call_logs').select('call_date, outcome, interest_level, call_purpose, follow_up_status, summary, next_action').eq('lead_id', leadId).order('call_date', { ascending: false }).limit(8),
    sb.from('meeting_logs').select('meeting_date, meeting_type, outcome, notes, next_action').eq('lead_id', leadId).order('meeting_date', { ascending: false }).limit(5),
    sb.from('customer_notes').select('title, description, created_at').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(8),
    sb.from('follow_up_reminders').select('due_date, follow_up_type, description, status').eq('lead_id', leadId).eq('status', 'Pending').order('due_date', { ascending: true }).limit(5),
    sb.from('customer_documents').select('category, verification_status').eq('lead_id', leadId).limit(20),
    sb.from('loan_applications').select('bank_name, product_name, application_status, applied_amount, approved_amount, disbursement_status, rejection_reason').eq('lead_id', leadId).limit(8),
  ]);

  let calls = (callsRes.data || []) as Array<Record<string, unknown>>;
  if (callsRes.error && callsRes.error.code === '42703') {
    const legacyCalls = await sb
      .from('call_logs')
      .select('call_date, outcome, interest_level, summary, next_action')
      .eq('lead_id', leadId)
      .order('call_date', { ascending: false })
      .limit(8);
    calls = (legacyCalls.data || []) as Array<Record<string, unknown>>;
  }
  const meetings = meetRes.data || [];
  const notes = notesRes.data || [];
  const reminders = remRes.data || [];
  const docs = docsRes.data || [];
  const apps = appsRes.data || [];

  const compactContext = {
    loan_category: lead.loan_category,
    required_amount: formatInrPlain(lead.required_loan_amount),
    employment_type: lead.employment_type || 'Not disclosed',
    monthly_income: formatInrPlain(lead.monthly_income),
    cibil_score: lead.cibil_score ?? 'Not captured',
    status: lead.status,
    priority: lead.priority,
    lead_source: lead.lead_source,
    location: [lead.city, lead.state].filter(Boolean).join(', ') || 'Not captured',
    next_follow_up_date: lead.next_follow_up_date || null,
    calls: calls.map((c) => ({
      date: c.call_date,
      outcome: c.outcome,
      interest: c.interest_level,
      purpose: c.call_purpose || null,
      follow_up_status: c.follow_up_status || null,
      summary: sanitizeForAiPrompt(String(c.summary || ''), 200),
      next: sanitizeForAiPrompt(String(c.next_action || ''), 120),
    })),
    meetings: meetings.map((m) => ({
      date: m.meeting_date,
      type: m.meeting_type,
      outcome: m.outcome,
      notes: sanitizeForAiPrompt(m.notes, 200),
      next: sanitizeForAiPrompt(m.next_action, 120),
    })),
    notes: notes.map((n) => ({
      title: sanitizeForAiPrompt(n.title, 80),
      text: sanitizeForAiPrompt(n.description, 220),
    })),
    pending_followups: reminders.map((r) => ({
      due: r.due_date,
      type: r.follow_up_type,
      desc: sanitizeForAiPrompt(r.description, 120),
    })),
    documents: docs.map((d) => ({ cat: d.category, status: d.verification_status })),
    applications: apps.map((a) => ({
      bank: a.bank_name,
      product: a.product_name,
      status: a.application_status,
      applied: formatInrPlain(a.applied_amount),
      approved: a.approved_amount ? formatInrPlain(a.approved_amount) : null,
      disbursed: a.disbursement_status,
      rejection_reason: sanitizeForAiPrompt(a.rejection_reason, 120) || null,
    })),
  };

  // ---------------------------------------------------------------------------
  // 2. AI CUSTOMER ENQUIRY SUMMARY
  // ---------------------------------------------------------------------------
  if (action === 'summarize') {
    const cacheKey = buildAiCacheKey(['lead_summary', session.uid, leadId, compactContext]);
    if (!forceRefresh) {
      const cached = readAiCache<EnquirySummaryResult>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }

    const aiRes = await generateStructuredJson<{
      customer_requirement: string;
      loan_type_and_amount: string;
      key_concerns: string[];
      customer_interest: string;
      missing_information: string[];
      next_action: string;
    }>({
      systemInstruction:
        'You summarize Indian loan CRM interactions for Vidhata Finance staff. STRICT RULE: Rely ONLY on the provided JSON facts. Never invent customer statements, income, dates, objections, or approval promises. If calls/notes are empty, say clearly that no interaction notes are recorded yet.',
      prompt: `Create a structured enquiry summary from this masked CRM record:\n${JSON.stringify(compactContext)}`,
      schema: {
        type: 'object',
        properties: {
          customer_requirement: { type: 'string' },
          loan_type_and_amount: { type: 'string' },
          key_concerns: { type: 'array', items: { type: 'string' } },
          customer_interest: { type: 'string' },
          missing_information: { type: 'array', items: { type: 'string' } },
          next_action: { type: 'string' },
        },
        required: [
          'customer_requirement',
          'loan_type_and_amount',
          'key_concerns',
          'customer_interest',
          'missing_information',
          'next_action',
        ],
      },
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
    }

    const payload: EnquirySummaryResult = {
      lead_id: lead.id,
      customer_name: lead.customer_name,
      generated_at: new Date().toISOString(),
      cached: false,
      customer_requirement: aiRes.data.customer_requirement,
      loan_type_and_amount: aiRes.data.loan_type_and_amount,
      key_concerns: (aiRes.data.key_concerns || []).slice(0, 6),
      customer_interest: aiRes.data.customer_interest,
      missing_information: (aiRes.data.missing_information || []).slice(0, 6),
      next_action: aiRes.data.next_action,
      interaction_counts: {
        calls: calls.length,
        meetings: meetings.length,
        notes: notes.length,
        pending_followups: reminders.length,
        documents: docs.length,
        applications: apps.length,
      },
    };
    writeAiCache(cacheKey, payload);
    return NextResponse.json(payload);
  }

  // ---------------------------------------------------------------------------
  // 3. AI FOLLOW-UP MESSAGE GENERATOR
  // ---------------------------------------------------------------------------
  if (action === 'followup') {
    const channelRaw = typeof body.channel === 'string' ? body.channel.toLowerCase() : 'whatsapp';
    const scenarioRaw = typeof body.scenario === 'string' ? body.scenario.toLowerCase() : 'general_followup';
    const customContext = sanitizeForAiPrompt(typeof body.extra_note === 'string' ? body.extra_note : '', 200);

    const channel: FollowUpChannel = VALID_CHANNELS.has(channelRaw as FollowUpChannel)
      ? (channelRaw as FollowUpChannel)
      : 'whatsapp';
    const scenario: FollowUpScenario = VALID_SCENARIOS.has(scenarioRaw as FollowUpScenario)
      ? (scenarioRaw as FollowUpScenario)
      : 'general_followup';

    const cacheKey = buildAiCacheKey(['lead_followup', session.uid, leadId, channel, scenario, customContext, compactContext]);
    if (!forceRefresh) {
      const cached = readAiCache<FollowUpDraftResult>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }

    const customerPlaceholder = safeNameOnly(lead.customer_name).split(' ')[0];
    const senderName = safeNameOnly(session.name);

    const aiRes = await generateStructuredJson<{
      subject: string | null;
      message: string;
      notes: string[];
    }>({
      systemInstruction:
        'You draft polite, compliant Indian loan advisory messages for Vidhata Finance employees to review before sending. NEVER promise or guarantee loan approval, invent interest rates, or include raw sensitive IDs. Use [Customer Name] style? No, use the exact first name provided in prompt. Keep SMS under 300 chars, WhatsApp crisp and friendly with short paragraphs, and Email structured with a clear subject line.',
      prompt: `Draft a ${channel.toUpperCase()} message for scenario "${FOLLOW_UP_SCENARIO_LABELS[scenario]}".
Customer first name: ${customerPlaceholder}
Sender name: ${senderName} (Vidhata Finance)
Optional employee instruction: ${customContext || 'None'}
CRM facts (masked):\n${JSON.stringify(compactContext)}`,
      schema: {
        type: 'object',
        properties: {
          subject: { type: ['string', 'null'] },
          message: { type: 'string' },
          notes: { type: 'array', items: { type: 'string' } },
        },
        required: ['subject', 'message', 'notes'],
      },
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
    }

    const payload: FollowUpDraftResult = {
      lead_id: lead.id,
      channel,
      scenario,
      subject: channel === 'email' ? aiRes.data.subject || `Update on your ${lead.loan_category} enquiry — Vidhata Finance` : null,
      message: aiRes.data.message,
      notes: (aiRes.data.notes || []).slice(0, 4),
      cached: false,
      generated_at: new Date().toISOString(),
    };
    writeAiCache(cacheKey, payload);
    return NextResponse.json(payload);
  }

  return NextResponse.json({ error: `Unsupported AI lead action: ${action}` }, { status: 400 });
}
