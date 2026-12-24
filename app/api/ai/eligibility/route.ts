import { NextResponse } from 'next/server';
import {
  buildAiCacheKey,
  formatInrPlain,
  generateStructuredJson,
  readAiCache,
  writeAiCache,
} from '@/lib/ai-server';
import {
  buildCustomerProfileFromLead,
  getMissingChecklistDocuments,
} from '@/lib/ai-deterministic';
import type {
  EligibilityAssistantResult,
  LenderExplanationItem,
  LenderRecommendationsResult,
} from '@/lib/ai-types';
import { formatRateDisplay } from '@/lib/bank-verification';

function formatFeeDisplay(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return 'Not disclosed';
  return `${Number(pct)}%`;
}
import { computeFinancials, runForecast } from '@/lib/forecasting';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';
import type { CustomerProfile, Lender, LoanProduct } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (!body || (body.action !== 'eligibility' && body.action !== 'lenders')) {
    return NextResponse.json({ error: 'Specify action as "eligibility" or "lenders".' }, { status: 400 });
  }

  const action = body.action as 'eligibility' | 'lenders';
  const forceRefresh = body.refresh === true;
  let profile: CustomerProfile | null = null;
  let missingFields: string[] = [];
  let uploadedDocCats: string[] = [];
  let leadId: string | null = null;

  if (typeof body.lead_id === 'string' && UUID_RE.test(body.lead_id)) {
    leadId = body.lead_id;
    let leadQuery = sb
      .from('leads')
      .select(
        'id, customer_name, loan_category, required_loan_amount, employment_type, monthly_income, cibil_score, city, state, pincode, assigned_to'
      )
      .eq('id', leadId);
    if (!adminCaller) {
      leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    }
    const [leadRes, docsRes] = await Promise.all([
      leadQuery.maybeSingle(),
      sb.from('customer_documents').select('category').eq('lead_id', leadId).limit(30),
    ]);
    if (leadRes.error) return NextResponse.json({ error: leadRes.error.message }, { status: 500 });
    if (!leadRes.data) {
      return NextResponse.json({ error: 'Customer lead not found or not accessible.' }, { status: 404 });
    }
    uploadedDocCats = (docsRes.data || []).map((d) => String(d.category || ''));
    const overrides = (body.overrides && typeof body.overrides === 'object'
      ? body.overrides
      : undefined) as
      | {
          age?: number;
          tenure_months?: number;
          existing_emi?: number;
          property_market_value?: number;
          cibil_score?: number;
          monthly_income?: number;
          required_amount?: number;
        }
      | undefined;

    const built = buildCustomerProfileFromLead(leadRes.data, overrides);
    profile = built.profile;
    missingFields = built.missingFields;
  } else if (body.profile && typeof body.profile === 'object') {
    const raw = body.profile as CustomerProfile;
    profile = {
      ...raw,
      // Strip sensitive contact identifiers before any AI call
      customer_name: 'Applicant',
      mobile: '',
    };
    if (!profile.monthly_net_salary && !profile.monthly_gross_salary && !profile.avg_monthly_income && !profile.annual_net_profit) {
      missingFields.push('Monthly or annual income');
    }
    if (!profile.cibil_score) missingFields.push('CIBIL score');
    if (profile.secured && !profile.property?.market_value) missingFields.push('Property market value');
  } else {
    return NextResponse.json({ error: 'Provide either lead_id or a customer profile.' }, { status: 400 });
  }

  // Always reuse the existing verified deterministic calculations from lib/forecasting.ts
  const financials = computeFinancials(profile);
  const missingDocuments = getMissingChecklistDocuments(profile.loan_type, uploadedDocCats);

  // ---------------------------------------------------------------------------
  // 5. AI LOAN ELIGIBILITY ASSISTANT
  // ---------------------------------------------------------------------------
  if (action === 'eligibility') {
    const compactInput = {
      loan_type: profile.loan_type,
      employment_type: profile.employment_type,
      required_amount: profile.required_amount,
      tenure_months: profile.tenure_months,
      cibil_score: profile.cibil_score || null,
      secured: profile.secured,
      default_or_settlement: Boolean(profile.default_or_settlement),
      previous_rejection: Boolean(profile.previous_rejection),
      credit_card_utilization_pct: profile.credit_card_utilization_pct ?? null,
      recent_inquiries: profile.recent_inquiries ?? null,
      financials,
      missing_data_fields: missingFields,
      missing_documents: missingDocuments,
    };

    const cacheKey = buildAiCacheKey(['ai_eligibility', session.uid, leadId, compactInput]);
    if (!forceRefresh) {
      const cached = readAiCache<EligibilityAssistantResult>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }

    const aiRes = await generateStructuredJson<{
      income_assessment: string;
      emi_and_foir_note: string;
      eligible_amount_summary: string;
      potential_issues: string[];
      next_steps: string[];
    }>({
      systemInstruction:
        'You are a careful loan eligibility assistant for Vidhata Finance employees. STRICT RULES: Use ONLY the exact pre-calculated figures from our verified engine (do NOT recalculate, invent bank eligibility rules, or guarantee loan approval). Clearly flag missing information and potential risks.',
      prompt: `Explain this applicant's eligibility using the verified engine output below:\n${JSON.stringify(compactInput)}`,
      schema: {
        type: 'object',
        properties: {
          income_assessment: { type: 'string' },
          emi_and_foir_note: { type: 'string' },
          eligible_amount_summary: { type: 'string' },
          potential_issues: { type: 'array', items: { type: 'string' } },
          next_steps: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'income_assessment',
          'emi_and_foir_note',
          'eligible_amount_summary',
          'potential_issues',
          'next_steps',
        ],
      },
    });

    if (!aiRes.ok) {
      return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
    }

    const payload: EligibilityAssistantResult = {
      generated_at: new Date().toISOString(),
      cached: false,
      metrics: financials,
      income_assessment: aiRes.data.income_assessment,
      emi_and_foir_note: aiRes.data.emi_and_foir_note,
      eligible_amount_summary: aiRes.data.eligible_amount_summary,
      missing_documents: missingDocuments,
      missing_data_fields: missingFields,
      potential_issues: (aiRes.data.potential_issues || []).slice(0, 6),
      next_steps: (aiRes.data.next_steps || []).slice(0, 5),
      disclaimer:
        'Calculated using Vidhata Finance’s existing deterministic formulas. This is an indicative policy assessment, not a bank sanction or approval guarantee.',
    };
    writeAiCache(cacheKey, payload);
    return NextResponse.json(payload);
  }

  // ---------------------------------------------------------------------------
  // 6. AI LENDER RECOMMENDATIONS (uses existing bank DB + runForecast())
  // ---------------------------------------------------------------------------
  const [lendersRes, productsRes] = await Promise.all([
    sb.from('lenders').select('*').eq('is_active', true),
    sb.from('loan_products').select('*').eq('is_active', true),
  ]);

  if (lendersRes.error || productsRes.error) {
    return NextResponse.json(
      { error: lendersRes.error?.message || productsRes.error?.message || 'Could not load lender database.' },
      { status: 500 }
    );
  }

  const lenders = (lendersRes.data || []) as Lender[];
  const products = (productsRes.data || []) as LoanProduct[];
  const { result: forecast } = runForecast(profile, lenders, products);
  const topRecs = forecast.recommendations.slice(0, 5);
  const altRecs = forecast.recommendations.slice(5, 9);

  const structuredMatches = topRecs.map((r) => ({
    lender_name: r.lender.brand_name,
    product_name: r.product.product_name,
    eligibility_status: r.eligibility,
    suitability_score: r.suitability_score,
    interest_rate_display: formatRateDisplay(r.product.interest_min, r.product.interest_max),
    processing_fee_display: formatFeeDisplay(r.product.processing_fee_pct),
    max_eligible_amount: r.max_eligible_amount,
    estimated_emi: r.estimated_emi,
    verification_status: r.product.verification_status || 'Pending Verification',
    last_verified_at: r.product.last_verified_at || null,
    passed_checks: r.checks.filter((c) => c.status === 'pass').map((c) => `${c.criterion}: ${c.detail}`),
    missing_info: r.missing_info,
    risks: r.risks,
  }));

  const unavailableNotes: string[] = [];
  for (const r of topRecs) {
    if (r.product.verification_status !== 'Verified') {
      unavailableNotes.push(
        `${r.lender.brand_name} (${r.product.product_name}) is marked "${r.product.verification_status || 'Unverified'}" — confirm latest rates on official bank portal.`
      );
    }
    if (r.missing_info.length > 0) {
      unavailableNotes.push(`${r.lender.brand_name}: ${r.missing_info.slice(0, 2).join('; ')}`);
    }
  }

  if (topRecs.length === 0) {
    return NextResponse.json({
      generated_at: new Date().toISOString(),
      cached: false,
      summary:
        'No active lender products currently matched all criteria in the verified database. Review applicant CIBIL, income, tenure, or loan category details.',
      recommendations: [],
      alternative_lenders: [],
      unavailable_data_notes: [
        `${forecast.rejected_count} product(s) checked were marked Not Eligible by the policy engine.`,
        ...missingFields.map((f) => `Missing input: ${f}`),
      ],
      disclaimer:
        'Based strictly on published lender criteria stored in Vidhata Finance. Never guarantees approval.',
    } satisfies LenderRecommendationsResult);
  }

  const cacheKey = buildAiCacheKey(['ai_lenders', session.uid, leadId, profile.loan_type, profile.required_amount, structuredMatches]);
  if (!forceRefresh) {
    const cached = readAiCache<LenderRecommendationsResult>(cacheKey);
    if (cached) return NextResponse.json({ ...cached, cached: true });
  }

  const aiRes = await generateStructuredJson<{
    summary: string;
    explanations: Array<{
      lender_name: string;
      why_matches: string;
      outdated_or_unavailable_note: string | null;
    }>;
    alternative_notes: Array<{
      lender_name: string;
      reason: string;
    }>;
  }>({
    systemInstruction:
      'You explain matched lenders from Vidhata Finance’s verified bank policy database. STRICT RULES: NEVER fabricate interest rates, fees, policies, or approval probabilities. Cite ONLY values present in the input JSON. Clearly call out any unverified/outdated or missing lender criteria.',
    prompt: `Applicant: ${profile.loan_type}, ${formatInrPlain(profile.required_amount)}, tenure ${profile.tenure_months} months, CIBIL ${profile.cibil_score || 'unknown'}, FOIR projected ${financials.foir_projected_pct}%.\nTop matched lenders:\n${JSON.stringify(structuredMatches)}\nAlternative lenders:\n${JSON.stringify(altRecs.map((a) => ({ lender_name: a.lender.brand_name, product_name: a.product.product_name, eligibility: a.eligibility, score: a.suitability_score, rate: formatRateDisplay(a.product.interest_min, a.product.interest_max) })))}`,
    schema: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        explanations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              lender_name: { type: 'string' },
              why_matches: { type: 'string' },
              outdated_or_unavailable_note: { type: ['string', 'null'] },
            },
            required: ['lender_name', 'why_matches', 'outdated_or_unavailable_note'],
          },
        },
        alternative_notes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              lender_name: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['lender_name', 'reason'],
          },
        },
      },
      required: ['summary', 'explanations', 'alternative_notes'],
    },
  });

  if (!aiRes.ok) {
    return NextResponse.json({ error: aiRes.error }, { status: aiRes.status });
  }

  const explainMap = new Map(aiRes.data.explanations.map((e) => [e.lender_name.toLowerCase(), e]));
  const altNoteMap = new Map(aiRes.data.alternative_notes.map((e) => [e.lender_name.toLowerCase(), e.reason]));

  const recommendations: LenderExplanationItem[] = structuredMatches.map((m) => {
    const exp = explainMap.get(m.lender_name.toLowerCase());
    return {
      lender_name: m.lender_name,
      product_name: m.product_name,
      eligibility_status: m.eligibility_status,
      suitability_score: m.suitability_score,
      interest_rate_display: m.interest_rate_display,
      processing_fee_display: m.processing_fee_display,
      max_eligible_amount: m.max_eligible_amount,
      estimated_emi: m.estimated_emi,
      verification_status: m.verification_status,
      last_verified_at: m.last_verified_at,
      why_matches: exp?.why_matches || m.passed_checks.slice(0, 2).join('; ') || 'Meets core published policy criteria.',
      key_criteria: m.passed_checks.slice(0, 4),
      missing_requirements: m.missing_info.slice(0, 4),
      outdated_or_unavailable_note:
        exp?.outdated_or_unavailable_note ||
        (m.verification_status !== 'Verified' ? `Verification status: ${m.verification_status}` : null),
    };
  });

  const payload: LenderRecommendationsResult = {
    generated_at: new Date().toISOString(),
    cached: false,
    summary: aiRes.data.summary,
    recommendations,
    alternative_lenders: altRecs.map((a) => ({
      lender_name: a.lender.brand_name,
      product_name: a.product.product_name,
      reason:
        altNoteMap.get(a.lender.brand_name.toLowerCase()) ||
        `${a.eligibility} · Suitability ${a.suitability_score}/100 · ${formatRateDisplay(a.product.interest_min, a.product.interest_max)}`,
    })),
    unavailable_data_notes: unavailableNotes.slice(0, 6),
    disclaimer:
      'Rates, fees, and eligibility rules come strictly from Vidhata Finance’s active lender database and runForecast() engine. Suitability is NOT an approval probability.',
  };

  writeAiCache(cacheKey, payload);
  return NextResponse.json(payload);
}
