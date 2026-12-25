import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  SETTINGS_KEYS,
  isReasonableRateForCategory,
  safeExternalUrl,
  type PendingBankUpdate,
  type ProductVerificationMeta,
  type VerificationHistoryEntry,
  type VerificationMetaMap,
} from '@/lib/bank-verification';

import {
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  safeErrorMessage,
} from '@/lib/security';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

const NUMERIC_PRODUCT_FIELDS = new Set([
  'interest_min',
  'interest_max',
  'processing_fee_pct',
  'min_amount',
  'max_amount',
  'min_income_monthly',
  'min_credit_score',
]);

const URL_FIELDS = new Set([
  'official_application_url',
  'website',
  'apply_url',
  'product_description_url',
  'interest_rate_url',
  'eligibility_url',
  'processing_fee_url',
  'source_document_url',
]);

function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const action = body?.action as 'approve' | 'reject' | undefined;
    const update = body?.update as PendingBankUpdate | undefined;
    // Derive reviewer strictly from verified authenticated session (ignore client-supplied spoofed names)
    const reviewer = (auth.session.login_id || auth.session.email || 'admin').slice(0, 80);

    if (!action || !['approve', 'reject'].includes(action) || !update || !update.product_id) {
      return NextResponse.json({ error: 'Invalid approval payload.' }, { status: 400 });
    }

    const supabase = getServerSupabase();
    if (!supabase) {
      return NextResponse.json({ error: 'Database is not configured on the server.' }, { status: 503 });
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    // Load current pending queue, meta, and history from app_settings
    const [pendingRes, metaRes, histRes] = await Promise.all([
      supabase.from('app_settings').select('value').eq('key', SETTINGS_KEYS.pending).maybeSingle(),
      supabase.from('app_settings').select('value').eq('key', SETTINGS_KEYS.meta).maybeSingle(),
      supabase.from('app_settings').select('value').eq('key', SETTINGS_KEYS.history).maybeSingle(),
    ]);

    const rawPending = pendingRes.data?.value;
    const rawMeta = metaRes.data?.value;
    const rawHistory = histRes.data?.value;

    const pendingList = Array.isArray(rawPending)
      ? (rawPending as PendingBankUpdate[])
      : [];
    const metaMap = (rawMeta && typeof rawMeta === 'object'
      ? rawMeta
      : {}) as VerificationMetaMap;
    const historyList = Array.isArray(rawHistory)
      ? (rawHistory as VerificationHistoryEntry[])
      : [];

    if (action === 'approve') {
      const productPatch: Record<string, unknown> = {
        last_verified_at: todayStr,
        verification_status: 'Verified',
        data_source: update.source_url,
      };
      const lenderPatch: Record<string, unknown> = {};
      const existingMeta: ProductVerificationMeta = metaMap[update.product_id] || {
        product_id: update.product_id,
      };
      const metaPatch: ProductVerificationMeta = {
        ...existingMeta,
        source_document_url: update.source_url,
        source_priority: update.source_priority,
        effective_date: update.effective_date || existingMeta.effective_date || null,
        source_unavailable: false,
        last_verified_at: nowIso,
        last_checked_at: nowIso,
      };

      for (const change of update.changes || []) {
        if (change.new_value === null || change.new_value === '') continue;

        if (URL_FIELDS.has(change.field)) {
          const validUrl = safeExternalUrl(change.new_value);
          if (!validUrl) {
            return NextResponse.json(
              { error: `Rejected invalid URL for ${change.label}.` },
              { status: 400 }
            );
          }
          if (change.target === 'product') {
            productPatch[change.field] = validUrl;
            if (change.field === 'official_application_url') {
              productPatch.url_last_verified = todayStr;
              metaPatch.apply_url = validUrl;
            }
          } else if (change.target === 'lender') {
            lenderPatch[change.field] = validUrl;
          } else {
            (metaPatch as Record<string, unknown>)[change.field] = validUrl;
          }
          continue;
        }

        if (change.target === 'product') {
          if (NUMERIC_PRODUCT_FIELDS.has(change.field)) {
            const num = Number(change.new_value);
            if (
              (change.field === 'interest_min' || change.field === 'interest_max') &&
              !isReasonableRateForCategory(update.product_name, num)
            ) {
              return NextResponse.json(
                { error: `Rate ${num}% is outside expected bounds for ${update.product_name}. Approval blocked to prevent category mismatch.` },
                { status: 400 }
              );
            }
            if (Number.isFinite(num)) productPatch[change.field] = num;
          } else {
            productPatch[change.field] = change.new_value;
          }
        } else if (change.target === 'meta') {
          if (['salaried_rate_min', 'salaried_rate_max', 'self_employed_rate_min', 'self_employed_rate_max'].includes(change.field)) {
            const num = Number(change.new_value);
            if (Number.isFinite(num) && isReasonableRateForCategory(update.product_name, num)) {
              (metaPatch as Record<string, unknown>)[change.field] = num;
            }
          } else {
            (metaPatch as Record<string, unknown>)[change.field] = change.new_value;
          }
        }
      }

      // Guard interest_min <= interest_max
      if (
        typeof productPatch.interest_min === 'number' &&
        typeof productPatch.interest_max === 'number' &&
        productPatch.interest_min > productPatch.interest_max
      ) {
        return NextResponse.json(
          { error: 'Minimum interest rate cannot exceed maximum interest rate.' },
          { status: 400 }
        );
      }

      const { error: prodErr } = await supabase
        .from('loan_products')
        .update(productPatch)
        .eq('id', update.product_id);
      if (prodErr) {
        return NextResponse.json({ error: `Failed to update product: ${prodErr.message}` }, { status: 500 });
      }

      if (Object.keys(lenderPatch).length > 0 && update.lender_id) {
        await supabase.from('lenders').update(lenderPatch).eq('id', update.lender_id);
      }

      // Log every approved field change into existing policy_updates table
      if (update.changes.length > 0) {
        await supabase.from('policy_updates').insert(
          update.changes.map(c => ({
            product_id: update.product_id,
            lender_name: update.lender_name,
            product_name: update.product_name,
            field_name: c.label,
            old_value: c.old_value,
            new_value: c.new_value,
            changed_by: reviewer,
          }))
        );
      }

      metaMap[update.product_id] = metaPatch;
      await supabase
        .from('app_settings')
        .upsert({ key: SETTINGS_KEYS.meta, value: metaMap, updated_at: nowIso }, { onConflict: 'key' });
    }

    const nextPending = pendingList.map(p =>
      p.id === update.id
        ? { ...p, status: action === 'approve' ? 'approved' : 'rejected', reviewed_at: nowIso, reviewed_by: reviewer }
        : p
    );

    const historyEntry: VerificationHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      product_id: update.product_id,
      lender_name: update.lender_name,
      product_name: update.product_name,
      action: action === 'approve' ? 'approved' : 'rejected',
      summary:
        action === 'approve'
          ? `Approved ${update.changes.length} verified field change(s) from official source.`
          : `Rejected staged update from scan (${update.changes.length} field(s)).`,
      source_url: update.source_url,
      changes: update.changes,
      performed_by: reviewer,
      created_at: nowIso,
    };

    const nextHistory = [historyEntry, ...historyList].slice(0, 200);

    await Promise.all([
      supabase
        .from('app_settings')
        .upsert({ key: SETTINGS_KEYS.pending, value: nextPending, updated_at: nowIso }, { onConflict: 'key' }),
      supabase
        .from('app_settings')
        .upsert({ key: SETTINGS_KEYS.history, value: nextHistory, updated_at: nowIso }, { onConflict: 'key' }),
    ]);

    await logSecurityEvent({
      db: supabase,
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: action === 'approve' ? 'bank_verification.approve' : 'bank_verification.reject',
      resourceType: 'loan_product',
      resourceId: update.product_id,
      result: 'success',
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
      metadata: { change_count: (update.changes || []).length, lender_name: update.lender_name },
    });

    return NextResponse.json({ ok: true, action, pending: nextPending, history: nextHistory, meta: metaMap });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to apply verification update.') },
      { status: 500 }
    );
  }
}
