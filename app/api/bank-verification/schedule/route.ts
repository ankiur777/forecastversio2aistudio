import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_VERIFICATION_SCHEDULE,
  SETTINGS_KEYS,
  isIntervalDue,
  type VerificationScheduleConfig,
} from '@/lib/bank-verification';
import {
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  safeErrorMessage,
} from '@/lib/security';
import { requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';

function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  try {
    const supabase = getServerSupabase();
    if (!supabase) {
      return NextResponse.json({ schedule: DEFAULT_VERIFICATION_SCHEDULE, due: {} });
    }
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', SETTINGS_KEYS.schedule)
      .maybeSingle();

    const schedule: VerificationScheduleConfig = {
      ...DEFAULT_VERIFICATION_SCHEDULE,
      ...((data?.value as Partial<VerificationScheduleConfig>) || {}),
    };

    const due = {
      interest_rates: schedule.enabled && isIntervalDue(schedule.last_rates_check_at, schedule.interest_rates_interval),
      product_info: schedule.enabled && isIntervalDue(schedule.last_products_check_at, schedule.product_info_interval),
      apply_links: schedule.enabled && isIntervalDue(schedule.last_links_check_at, schedule.apply_links_interval),
      eligibility: schedule.enabled && isIntervalDue(schedule.last_eligibility_check_at, schedule.eligibility_interval),
    };

    return NextResponse.json({ schedule, due });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to load schedule.') },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    const supabase = getServerSupabase();
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
    }

    const validIntervals = new Set(['daily', 'weekly', 'monthly', 'manual']);
    const schedule: VerificationScheduleConfig = {
      enabled: Boolean(body?.enabled),
      interest_rates_interval: ['daily', 'weekly', 'manual'].includes(body?.interest_rates_interval)
        ? body.interest_rates_interval
        : 'daily',
      product_info_interval: validIntervals.has(body?.product_info_interval)
        ? body.product_info_interval
        : 'weekly',
      apply_links_interval: validIntervals.has(body?.apply_links_interval)
        ? body.apply_links_interval
        : 'weekly',
      eligibility_interval: validIntervals.has(body?.eligibility_interval)
        ? body.eligibility_interval
        : 'weekly',
      last_rates_check_at: typeof body?.last_rates_check_at === 'string' ? body.last_rates_check_at : null,
      last_products_check_at: typeof body?.last_products_check_at === 'string' ? body.last_products_check_at : null,
      last_links_check_at: typeof body?.last_links_check_at === 'string' ? body.last_links_check_at : null,
      last_eligibility_check_at: typeof body?.last_eligibility_check_at === 'string' ? body.last_eligibility_check_at : null,
    };

    const { error } = await supabase
      .from('app_settings')
      .upsert(
        { key: SETTINGS_KEYS.schedule, value: schedule, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );
    if (error) return NextResponse.json({ error: safeErrorMessage(error, 'Failed to save schedule.') }, { status: 500 });

    await logSecurityEvent({
      db: supabase,
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: 'bank_verification.schedule_update',
      resourceType: 'app_settings',
      resourceId: SETTINGS_KEYS.schedule,
      result: 'success',
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
      metadata: { enabled: schedule.enabled },
    });

    return NextResponse.json({ ok: true, schedule });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to save schedule.') },
      { status: 500 }
    );
  }
}
