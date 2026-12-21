import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set([
  'Expected',
  'Submitted to Bank',
  'Approved',
  'Received',
  'Paid',
  'Disputed',
  'Cancelled',
]);

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    status?: string;
    commission_pct?: number;
    approved_commission?: number | null;
    received_commission?: number;
    bank_payout_amount?: number | null;
    paid_commission?: number;
    disputed_amount?: number;
    payment_date?: string | null;
    bank_received_date?: string | null;
    bank_reference?: string | null;
    reconciliation_notes?: string | null;
  } | null;

  if (!body?.id) return NextResponse.json({ error: 'Commission record id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const existing = await sb
    .from('commission_records')
    .select('disbursed_amount')
    .eq('id', body.id)
    .maybeSingle();

  const disbursed = Number(existing.data?.disbursed_amount || 0);
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.status && VALID_STATUSES.has(body.status)) {
    updates.status = body.status;
    if (body.status === 'Submitted to Bank') {
      updates.submitted_to_bank_at = new Date().toISOString();
    }
  }
  if (body.commission_pct !== undefined) {
    const pct = Math.max(0, Math.min(20, Number(body.commission_pct) || 0));
    updates.commission_pct = pct;
    updates.expected_commission = Number(((disbursed * pct) / 100).toFixed(2));
  }
  if (body.approved_commission !== undefined) {
    updates.approved_commission =
      body.approved_commission === null ? null : Math.max(0, Number(body.approved_commission) || 0);
  }
  if (body.received_commission !== undefined) {
    updates.received_commission = Math.max(0, Number(body.received_commission) || 0);
  }
  if (body.bank_payout_amount !== undefined) {
    updates.bank_payout_amount =
      body.bank_payout_amount === null ? null : Math.max(0, Number(body.bank_payout_amount) || 0);
  }
  if (body.paid_commission !== undefined) {
    updates.paid_commission = Math.max(0, Number(body.paid_commission) || 0);
  }
  if (body.disputed_amount !== undefined) {
    updates.disputed_amount = Math.max(0, Number(body.disputed_amount) || 0);
  }
  if (body.payment_date !== undefined) {
    updates.payment_date =
      body.payment_date && /^\d{4}-\d{2}-\d{2}$/.test(body.payment_date) ? body.payment_date : null;
  }
  if (body.bank_received_date !== undefined) {
    updates.bank_received_date =
      body.bank_received_date && /^\d{4}-\d{2}-\d{2}$/.test(body.bank_received_date)
        ? body.bank_received_date
        : null;
  }
  if (body.bank_reference !== undefined) {
    updates.bank_reference = body.bank_reference?.trim() || null;
  }
  if (body.reconciliation_notes !== undefined) {
    updates.reconciliation_notes = body.reconciliation_notes?.trim() || null;
  }

  const { error } = await sb.from('commission_records').update(updates).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Commission Reconciled',
    entity: 'commission_records',
    entity_id: body.id,
    details: updates,
  });

  return NextResponse.json({ ok: true });
}
