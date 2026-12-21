import { NextResponse } from 'next/server';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [accountsRes, permsRes] = await Promise.all([
    sb.rpc('vf_list_employee_accounts'),
    sb.from('report_permissions').select('*'),
  ]);

  if (permsRes.error) {
    return NextResponse.json({ error: permsRes.error.message }, { status: 400 });
  }

  const accounts = ((accountsRes.data || []) as Array<Record<string, unknown>>)
    .filter((a) => a.out_role !== 'Super Admin')
    .map((a) => ({
      user_id: String(a.out_id),
      login_id: String(a.out_login_id),
      name: String(a.out_name || a.out_email || ''),
      role: String(a.out_role || ''),
      designation: String(a.out_designation || ''),
    }));

  return NextResponse.json({
    accounts,
    permissions: permsRes.data || [],
  });
}

export async function PUT(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    user_id?: string;
    can_view_overview?: boolean;
    can_view_lead_sources?: boolean;
    can_view_products?: boolean;
    can_view_banks?: boolean;
    can_view_employees?: boolean;
    can_view_monthly?: boolean;
    can_view_pending?: boolean;
    can_view_rejections?: boolean;
    can_view_commissions?: boolean;
    can_view_cac?: boolean;
    can_view_funnel?: boolean;
    can_view_branches?: boolean;
    can_view_sub_dsas?: boolean;
    can_export?: boolean;
  } | null;

  if (!body?.user_id) return NextResponse.json({ error: 'user_id required.' }, { status: 400 });

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const row = {
    user_id: body.user_id,
    can_view_overview: Boolean(body.can_view_overview),
    can_view_lead_sources: Boolean(body.can_view_lead_sources),
    can_view_products: Boolean(body.can_view_products),
    can_view_banks: Boolean(body.can_view_banks),
    can_view_employees: Boolean(body.can_view_employees),
    can_view_monthly: Boolean(body.can_view_monthly),
    can_view_pending: Boolean(body.can_view_pending),
    can_view_rejections: Boolean(body.can_view_rejections),
    can_view_commissions: Boolean(body.can_view_commissions),
    can_view_cac: Boolean(body.can_view_cac),
    can_view_funnel: Boolean(body.can_view_funnel),
    can_view_branches: Boolean(body.can_view_branches),
    can_view_sub_dsas: Boolean(body.can_view_sub_dsas),
    can_export: Boolean(body.can_export),
    updated_by: auth.session.login_id,
    updated_at: new Date().toISOString(),
  };

  const { error } = await sb.from('report_permissions').upsert(row, { onConflict: 'user_id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Report Permissions Updated',
    entity: 'report_permissions',
    entity_id: body.user_id,
    details: row,
  });

  return NextResponse.json({ ok: true });
}
