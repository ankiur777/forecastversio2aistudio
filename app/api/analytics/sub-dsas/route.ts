import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [dsas, txs] = await Promise.all([
    sb.from('sub_dsas').select('*').order('name'),
    sb.from('sub_dsa_transactions').select('*').order('transaction_date', { ascending: false }),
  ]);

  if (dsas.error) return NextResponse.json({ error: dsas.error.message }, { status: 400 });
  return NextResponse.json({
    sub_dsas: dsas.data || [],
    transactions: txs.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    kind?: 'sub_dsa' | 'transaction';
    // sub_dsa fields
    name?: string;
    code?: string;
    contact_person?: string;
    mobile?: string;
    email?: string;
    city?: string;
    assigned_manager_id?: string | null;
    lead_source?: string;
    default_payout_pct?: number;
    notes?: string;
    // transaction fields
    sub_dsa_id?: string;
    transaction_date?: string;
    applications_count?: number;
    sanctions_count?: number;
    disbursements_count?: number;
    disbursement_amount?: number;
    bank_commission_received?: number;
    sub_dsa_commission_payable?: number;
    other_expenses?: number;
    payout_status?: 'Pending' | 'Approved' | 'Paid';
  } | null;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  if (body?.kind === 'transaction') {
    if (!body.sub_dsa_id) return NextResponse.json({ error: 'Sub-DSA is required.' }, { status: 400 });
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(body.transaction_date || '')
      ? body.transaction_date!
      : new Date().toISOString().slice(0, 10);
    const { data, error } = await sb
      .from('sub_dsa_transactions')
      .insert({
        sub_dsa_id: body.sub_dsa_id,
        transaction_date: txDate,
        applications_count: Math.max(0, Math.floor(Number(body.applications_count) || 0)),
        sanctions_count: Math.max(0, Math.floor(Number(body.sanctions_count) || 0)),
        disbursements_count: Math.max(0, Math.floor(Number(body.disbursements_count) || 0)),
        disbursement_amount: Math.max(0, Number(body.disbursement_amount) || 0),
        bank_commission_received: Math.max(0, Number(body.bank_commission_received) || 0),
        sub_dsa_commission_payable: Math.max(0, Number(body.sub_dsa_commission_payable) || 0),
        other_expenses: Math.max(0, Number(body.other_expenses) || 0),
        payout_status: ['Pending', 'Approved', 'Paid'].includes(body.payout_status || '')
          ? body.payout_status
          : 'Pending',
        notes: body.notes?.trim() || null,
        created_by: auth.session.login_id,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ transaction: data });
  }

  if (!body?.name?.trim()) {
    return NextResponse.json({ error: 'Sub-DSA name is required.' }, { status: 400 });
  }

  const { data, error } = await sb
    .from('sub_dsas')
    .insert({
      name: body.name.trim(),
      code: body.code?.trim() || null,
      contact_person: body.contact_person?.trim() || null,
      mobile: body.mobile?.trim() || null,
      email: body.email?.trim() || null,
      city: body.city?.trim() || null,
      assigned_manager_id: body.assigned_manager_id || null,
      lead_source: body.lead_source?.trim() || 'Partner Reference',
      default_payout_pct: Math.max(0, Math.min(20, Number(body.default_payout_pct) || 0)),
      is_active: true,
      notes: body.notes?.trim() || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ sub_dsa: data });
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const kind = url.searchParams.get('kind') || 'sub_dsa';
  if (!id) return NextResponse.json({ error: 'id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const table = kind === 'transaction' ? 'sub_dsa_transactions' : 'sub_dsas';
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
