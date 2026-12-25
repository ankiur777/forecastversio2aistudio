import { NextResponse } from 'next/server';
import { safeVerifyBankLink, type LinkCheckResult } from '@/lib/url-safety';
import { findUrlCandidatesForLender } from '@/lib/bank-verification';

import {
  checkRateLimit,
  rateLimitResponse,
  safeErrorMessage,
} from '@/lib/security';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

type CheckItemInput = {
  product_id: string;
  lender_id: string;
  lender_name: string;
  product_name: string;
  website?: string | null;
  official_application_url?: string | null;
  product_description_url?: string | null;
  interest_rate_url?: string | null;
  eligibility_url?: string | null;
  processing_fee_url?: string | null;
  auto_discover_replacement?: boolean;
};

type ItemResult = {
  product_id: string;
  checks: Partial<
    Record<
      'website' | 'apply_url' | 'product_description_url' | 'interest_rate_url' | 'eligibility_url' | 'processing_fee_url',
      LinkCheckResult
    >
  >;
  suggested_apply_url?: string | null;
  suggested_reason?: string | null;
  has_broken: boolean;
  has_warning: boolean;
  checked_at: string;
};

const MAX_BATCH = 25;
const CONCURRENCY = 4;

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => next()));
  return results;
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('bank_verify:links', auth.session.uid, 20, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit);

  try {
    const body = await req.json().catch(() => null);
    const items = Array.isArray(body?.items) ? (body.items as CheckItemInput[]).slice(0, MAX_BATCH) : [];

    if (items.length === 0) {
      return NextResponse.json({ error: 'Provide at least one product item to verify.' }, { status: 400 });
    }

    const results = await runWithConcurrency(items, CONCURRENCY, async (item): Promise<ItemResult> => {
      const checks: ItemResult['checks'] = {};
      const entries: [keyof ItemResult['checks'], string | null | undefined, boolean][] = [
        ['website', item.website, true],
        ['apply_url', item.official_application_url, false],
        ['product_description_url', item.product_description_url, false],
        ['interest_rate_url', item.interest_rate_url, false],
        ['eligibility_url', item.eligibility_url, false],
        ['processing_fee_url', item.processing_fee_url, false],
      ];

      for (const [key, url, isWebsite] of entries) {
        if (!url || !url.trim()) continue;
        checks[key] = await safeVerifyBankLink({
          url: url.trim(),
          expectedWebsite: item.website,
          lenderName: item.lender_name,
          productName: item.product_name,
          isWebsiteField: isWebsite,
        });
      }

      const applyCheck = checks.apply_url;
      let suggestedApplyUrl: string | null = null;
      let suggestedReason: string | null = null;

      const needsReplacement =
        !applyCheck ||
        ['broken', 'soft_404', 'domain_mismatch', 'product_mismatch', 'unreachable'].includes(applyCheck.status);

      if (needsReplacement && item.auto_discover_replacement !== false) {
        // First check if a redirect landed cleanly on a working official product page
        if (
          applyCheck &&
          applyCheck.reachable &&
          applyCheck.domain_match &&
          applyCheck.product_match &&
          applyCheck.final_url !== applyCheck.url
        ) {
          suggestedApplyUrl = applyCheck.final_url;
          suggestedReason = 'Official domain redirect resolved to live product page.';
        } else {
          // Probe official .bank.in / product-page candidates safely
          const candidates = findUrlCandidatesForLender(item.lender_name, item.product_name);
          for (const candidate of candidates) {
            if (candidate === item.official_application_url) continue;
            const cRes = await safeVerifyBankLink({
              url: candidate,
              expectedWebsite: item.website,
              lenderName: item.lender_name,
              productName: item.product_name,
              isWebsiteField: false,
            });
            if (cRes.reachable && cRes.domain_match && cRes.product_match && !cRes.is_homepage_fallback) {
              suggestedApplyUrl = cRes.final_url;
              suggestedReason = `Verified official ${item.product_name} page (${cRes.page_title || 'HTTP ' + cRes.http_code}).`;
              break;
            }
          }
        }
      } else if (applyCheck && applyCheck.status === 'redirect_ok' && applyCheck.final_url !== applyCheck.url) {
        suggestedApplyUrl = applyCheck.final_url;
        suggestedReason = `Redirects cleanly to official URL (e.g., .bank.in migration).`;
      }

      const allChecks = Object.values(checks).filter(Boolean) as LinkCheckResult[];
      const hasBroken = allChecks.some(c => ['broken', 'soft_404', 'unreachable'].includes(c.status));
      const hasWarning = allChecks.some(c =>
        ['domain_mismatch', 'product_mismatch', 'login_required', 'blocked', 'redirect_ok'].includes(c.status)
      );

      return {
        product_id: item.product_id,
        checks,
        suggested_apply_url: suggestedApplyUrl,
        suggested_reason: suggestedReason,
        has_broken: hasBroken,
        has_warning: hasWarning,
        checked_at: new Date().toISOString(),
      };
    });

    return NextResponse.json({ results, checked_count: results.length });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Link verification failed unexpectedly.') },
      { status: 500 }
    );
  }
}
