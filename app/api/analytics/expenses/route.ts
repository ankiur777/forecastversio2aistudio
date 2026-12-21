import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set(['Advertising', 'Marketing', 'Telecalling', 'Referral', 'Other']);

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('marketing_expenses')
    .select('*')
    .order('expense_month', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ expenses: data || [] });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    expense_month?: string; // YYYY-MM or YYYY-MM-DD
    lead_source?: string;
    expense_type?: string;
    amount?: number;
    notes?: string;
  } | null;

  const rawMonth = (body?.expense_month || '').trim();
  const normalizedMonth = /^\d{4}-\d{2}$/.test(rawMonth)
    ? `${rawMonth}-01`
    : /^\d{4}-\d{2}-\d{2}$/.test(rawMonth)
    ? `${rawMonth.slice(0, 7)}-01`
    : '';

  if (!normalizedMonth || !body?.lead_source?.trim()) {
    return NextResponse.json({ error: 'Month and lead source are required.' }, { status: 400 });
  }
  if (!body.expense_type || !VALID_TYPES.has(body.expense_type)) {
    return NextResponse.json({ error: 'Valid expense type is required.' }, { status: 400 });
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 0) {
    return NextResponse.json({ error: 'Expense amount must be a non-negative number.' }, { status: 400 });
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('marketing_expenses')
    .insert({
      expense_month: normalizedMonth,
      lead_source: body.lead_source.trim(),
      expense_type: body.expense_type,
      amount,
      notes: body.notes?.trim() || null,
      created_by: auth.session.login_id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ expense: data });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Expense id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('marketing_expenses').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
