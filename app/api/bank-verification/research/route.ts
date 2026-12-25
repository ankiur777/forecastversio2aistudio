import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { safeFetchPage, safeVerifyBankLink } from '@/lib/url-safety';
import {
  findUrlCandidatesForLender,
  isReasonableRateForCategory,
  type PendingFieldChange,
  type SourcePriorityTier,
} from '@/lib/bank-verification';

import {
  checkRateLimit,
  rateLimitResponse,
  safeErrorMessage,
} from '@/lib/security';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

type ResearchInput = {
  product_id: string;
  lender_id: string;
  lender_name: string;
  product_name: string;
  website?: string | null;
  current: {
    interest_min?: number | null;
    interest_max?: number | null;
    processing_fee_pct?: number | null;
    official_application_url?: string | null;
    product_description_url?: string | null;
    interest_rate_url?: string | null;
    eligibility_url?: string | null;
    processing_fee_url?: string | null;
    min_income_monthly?: number | null;
    min_credit_score?: number | null;
  };
};

const RESEARCH_SCHEMA = {
  type: 'object',
  properties: {
    interest_min: { type: ['number', 'null'] },
    interest_max: { type: ['number', 'null'] },
    salaried_rate_min: { type: ['number', 'null'] },
    salaried_rate_max: { type: ['number', 'null'] },
    self_employed_rate_min: { type: ['number', 'null'] },
    self_employed_rate_max: { type: ['number', 'null'] },
    rate_type: { type: 'string', enum: ['Fixed', 'Floating', 'Fixed / Floating', 'Not Available'] },
    processing_fee_pct: { type: ['number', 'null'] },
    processing_fee_text: { type: ['string', 'null'] },
    additional_charges: { type: ['string', 'null'] },
    loan_amount_slabs: { type: ['string', 'null'] },
    cibil_conditions: { type: ['string', 'null'] },
    eligibility_summary: { type: ['string', 'null'] },
    effective_date: { type: ['string', 'null'] },
    rate_validity_period: { type: ['string', 'null'] },
    confidence_note: { type: ['string', 'null'] },
  },
  required: ['rate_type'],
};

type ExtractedResearch = {
  interest_min?: number | null;
  interest_max?: number | null;
  salaried_rate_min?: number | null;
  salaried_rate_max?: number | null;
  self_employed_rate_min?: number | null;
  self_employed_rate_max?: number | null;
  rate_type?: 'Fixed' | 'Floating' | 'Fixed / Floating' | 'Not Available';
  processing_fee_pct?: number | null;
  processing_fee_text?: string | null;
  additional_charges?: string | null;
  loan_amount_slabs?: string | null;
  cibil_conditions?: string | null;
  eligibility_summary?: string | null;
  effective_date?: string | null;
  rate_validity_period?: string | null;
  confidence_note?: string | null;
};

function sanitizeRate(val: unknown, productName: string): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return isReasonableRateForCategory(productName, val) ? Number(val.toFixed(2)) : null;
}

function pushIfChanged(
  changes: PendingFieldChange[],
  field: string,
  label: string,
  oldVal: unknown,
  newVal: unknown,
  target: 'product' | 'lender' | 'meta'
) {
  if (newVal === null || newVal === undefined || newVal === '') return;
  const oldStr = oldVal === null || oldVal === undefined || oldVal === '' ? null : String(oldVal);
  const newStr = String(newVal);
  if (oldStr !== newStr) {
    changes.push({ field, label, old_value: oldStr, new_value: newStr, target });
  }
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('bank_verify:research', auth.session.uid, 15, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit);

  try {
    const input = (await req.json().catch(() => null)) as ResearchInput | null;
    if (!input || !input.product_id || !input.lender_name || !input.product_name) {
      return NextResponse.json({ error: 'Missing required lender/product parameters.' }, { status: 400 });
    }

    const candidates = [
      input.current.official_application_url,
      input.current.interest_rate_url,
      input.current.product_description_url,
      ...findUrlCandidatesForLender(input.lender_name, input.product_name),
    ].filter((u): u is string => Boolean(u && u.trim()));

    const uniqueCandidates = Array.from(new Set(candidates));

    let verifiedUrl: string | null = null;
    let verifiedTitle: string | null = null;
    let fetchedText = '';
    let sourcePriority: SourcePriorityTier = 'Official Product Page';
    let linkWarning: string | null = null;

    for (const url of uniqueCandidates) {
      const check = await safeVerifyBankLink({
        url,
        expectedWebsite: input.website,
        lenderName: input.lender_name,
        productName: input.product_name,
      });

      if (check.reachable && check.domain_match && check.product_match && !check.is_homepage_fallback) {
        try {
          const page = await safeFetchPage(check.final_url, { checkRobots: true });
          verifiedUrl = page.finalUrl;
          verifiedTitle = page.title;
          fetchedText = page.text;
          if (/interest|rate/i.test(page.finalUrl) || /interest rate/i.test(page.title || '')) {
            sourcePriority = 'Official Interest Rate Page';
          } else if (page.contentType && /pdf/i.test(page.contentType)) {
            sourcePriority = 'Official PDF Rate Card';
          } else {
            sourcePriority = 'Official Product Page';
          }
          break;
        } catch (fetchErr) {
          linkWarning = fetchErr instanceof Error ? fetchErr.message : 'Blocked by site policy.';
        }
      } else if (!linkWarning && check.error) {
        linkWarning = check.error;
      }
    }

    if (!verifiedUrl) {
      return NextResponse.json({
        product_id: input.product_id,
        source_unavailable: true,
        source_url: uniqueCandidates[0] || null,
        error:
          linkWarning ||
          `Could not reach a verified official ${input.product_name} page for ${input.lender_name}. Existing verified data has NOT been overwritten.`,
        changes: [],
      });
    }

    const changes: PendingFieldChange[] = [];

    // Check if the official URL itself improved/redirected
    if (verifiedUrl !== input.current.official_application_url) {
      pushIfChanged(
        changes,
        'official_application_url',
        'Official Apply URL',
        input.current.official_application_url,
        verifiedUrl,
        'product'
      );
    }

    let extracted: ExtractedResearch | null = null;
    let aiNotice: string | null = null;

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey.trim() && fetchedText.length > 60) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: [
            `You are verifying official Indian bank loan data for "${input.lender_name}" — strictly for loan product "${input.product_name}".`,
            'CRITICAL RULES:',
            '1. Extract ONLY figures explicitly written in the supplied official page text. NEVER invent or guess rates.',
            `2. Do NOT use Home Loan rates for Personal Loan/LAP or vice versa. Only return rates clearly tied to "${input.product_name}".`,
            '3. Distinguish advertised starting rates, salaried vs self-employed rates, and fixed vs floating.',
            '4. If a rate or charge is not published in the page text, return null (or "Not Available" for rate_type).',
            '5. Return valid JSON matching the schema.',
          ].join('\n'),
          input: `Official Source URL: ${verifiedUrl}\nPage Title: ${verifiedTitle || 'N/A'}\n\nOfficial Page Text:\n${fetchedText.slice(0, 5500)}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESEARCH_SCHEMA,
          },
        });
        if (interaction.output_text) {
          extracted = JSON.parse(interaction.output_text) as ExtractedResearch;
        }
      } catch (aiErr) {
        const msg = aiErr instanceof Error ? aiErr.message : '';
        aiNotice = /api key|403|401/i.test(msg)
          ? 'Link verified live, but AI rate extraction requires a valid GEMINI_API_KEY in Settings > Secrets.'
          : 'Link verified live, but structured AI extraction could not complete. Manual rate review recommended.';
      }
    } else if (!apiKey || !apiKey.trim()) {
      aiNotice = 'Link verified live. Add GEMINI_API_KEY in Settings > Secrets to enable AI extraction of interest rate slabs and eligibility text.';
    } else {
      aiNotice = 'Official page returned limited text (possibly JS-rendered or PDF). Manual rate verification recommended.';
    }

    if (extracted) {
      const eMin = sanitizeRate(extracted.interest_min, input.product_name);
      const eMax = sanitizeRate(extracted.interest_max, input.product_name);
      const validBand = eMin == null || eMax == null || eMin <= eMax;

      if (validBand) {
        pushIfChanged(changes, 'interest_min', 'Min Interest Rate (% p.a.)', input.current.interest_min, eMin, 'product');
        pushIfChanged(changes, 'interest_max', 'Max Interest Rate (% p.a.)', input.current.interest_max, eMax, 'product');
      }

      if (typeof extracted.processing_fee_pct === 'number' && extracted.processing_fee_pct >= 0 && extracted.processing_fee_pct <= 10) {
        pushIfChanged(
          changes,
          'processing_fee_pct',
          'Processing Fee (%)',
          input.current.processing_fee_pct,
          Number(extracted.processing_fee_pct.toFixed(2)),
          'product'
        );
      }

      pushIfChanged(changes, 'salaried_rate_min', 'Salaried Min Rate (%)', null, sanitizeRate(extracted.salaried_rate_min, input.product_name), 'meta');
      pushIfChanged(changes, 'salaried_rate_max', 'Salaried Max Rate (%)', null, sanitizeRate(extracted.salaried_rate_max, input.product_name), 'meta');
      pushIfChanged(changes, 'self_employed_rate_min', 'Self-Employed Min Rate (%)', null, sanitizeRate(extracted.self_employed_rate_min, input.product_name), 'meta');
      pushIfChanged(changes, 'self_employed_rate_max', 'Self-Employed Max Rate (%)', null, sanitizeRate(extracted.self_employed_rate_max, input.product_name), 'meta');
      if (extracted.rate_type && extracted.rate_type !== 'Not Available') {
        pushIfChanged(changes, 'rate_type', 'Rate Type (Fixed/Floating)', null, extracted.rate_type, 'meta');
      }
      pushIfChanged(changes, 'processing_fee_text', 'Processing Fee Details', null, extracted.processing_fee_text, 'meta');
      pushIfChanged(changes, 'additional_charges', 'Additional Charges', null, extracted.additional_charges, 'meta');
      pushIfChanged(changes, 'loan_amount_slabs', 'Loan Amount Slabs', null, extracted.loan_amount_slabs, 'meta');
      pushIfChanged(changes, 'cibil_conditions', 'CIBIL-Based Conditions', null, extracted.cibil_conditions, 'meta');
      pushIfChanged(changes, 'eligibility_summary', 'Eligibility Summary', null, extracted.eligibility_summary, 'meta');
      pushIfChanged(changes, 'effective_date', 'Effective Date', null, extracted.effective_date, 'meta');
      pushIfChanged(changes, 'rate_validity_period', 'Rate Validity Period', null, extracted.rate_validity_period, 'meta');
    }

    return NextResponse.json({
      product_id: input.product_id,
      lender_id: input.lender_id,
      lender_name: input.lender_name,
      product_name: input.product_name,
      source_unavailable: false,
      source_url: verifiedUrl,
      source_title: verifiedTitle,
      source_priority: sourcePriority,
      effective_date: extracted?.effective_date || null,
      notes: [extracted?.confidence_note, aiNotice].filter(Boolean).join(' ') || null,
      changes,
      checked_at: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Official bank research failed.') },
      { status: 500 }
    );
  }
}
