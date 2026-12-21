import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_DAILY = {
  calls_target: 50,
  connected_calls_target: 25,
  qualified_leads_target: 10,
  documents_target: 5,
  applications_target: 3,
};

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const today = new Date().toISOString().slice(0, 10);
  const adminCaller = isAdmin(auth.session);

  const [membersRes, targetsRes, leadsRes, callsRes, docsRes, appsRes] = await Promise.all([
    adminCaller
      ? sb.from('team_members').select('id, name, employee_id, login_id, role, monthly_target_amount, is_active').neq('role', 'Super Admin').order('name')
      : sb.from('team_members').select('id, name, employee_id, login_id, role, monthly_target_amount, is_active').eq('id', auth.session.team_member_id || '00000000-0000-0000-0000-000000000000'),
    adminCaller
      ? sb.from('daily_sales_targets').select('*').order('created_at', { ascending: false })
      : sb.from('daily_sales_targets').select('*').eq('team_member_id', auth.session.team_member_id || '00000000-0000-0000-0000-000000000000'),
    sb.from('leads').select('id, assigned_to, status, created_at').eq('is_archived', false),
    sb.from('call_logs').select('id, lead_id, call_date, outcome').eq('call_date', today),
    sb.from('customer_documents').select('id, lead_id, created_at').gte('created_at', `${today}T00:00:00`),
    sb.from('loan_applications').select('id, lead_id, created_at').gte('created_at', `${today}T00:00:00`),
  ]);

  const members = membersRes.data || [];
  const targets = targetsRes.data || [];
  const leads = leadsRes.data || [];
  const calls = callsRes.data || [];
  const docs = docsRes.data || [];
  const apps = appsRes.data || [];

  const targetByMember = new Map<string, typeof DEFAULT_DAILY & { id?: string }>();
  for (const t of targets) {
    if (t.team_member_id && !targetByMember.has(t.team_member_id)) {
      targetByMember.set(t.team_member_id, t);
    }
  }

  const rows = members.map((m: { id: string; name: string; employee_id: string | null; login_id: string | null; role: string; monthly_target_amount: number; is_active: boolean }) => {
    const t = targetByMember.get(m.id) || DEFAULT_DAILY;
    const myLeadIds = new Set(leads.filter((l: { assigned_to: string | null }) => l.assigned_to === m.id).map((l: { id: string }) => l.id));
    const myCalls = calls.filter((c: { lead_id: string }) => myLeadIds.has(c.lead_id));
    const myConnected = myCalls.filter((c: { outcome: string }) => c.outcome === 'Connected');
    const myQualified = leads.filter((l: { assigned_to: string | null; status: string }) => l.assigned_to === m.id && ['Interested', 'Documents Pending', 'Documents Received', 'Eligibility Checked', 'Bank Recommended', 'Application Submitted', 'Sanctioned', 'Disbursed'].includes(l.status));
    const myDocs = docs.filter((d: { lead_id: string }) => myLeadIds.has(d.lead_id));
    const myApps = apps.filter((a: { lead_id: string }) => myLeadIds.has(a.lead_id));

    return {
      member: m,
      targets: {
        calls_target: Number(t.calls_target ?? 50),
        connected_calls_target: Number(t.connected_calls_target ?? 25),
        qualified_leads_target: Number(t.qualified_leads_target ?? 10),
        documents_target: Number(t.documents_target ?? 5),
        applications_target: Number(t.applications_target ?? 3),
      },
      actuals: {
        calls: myCalls.length,
        connected: myConnected.length,
        qualified: myQualified.length,
        documents: myDocs.length,
        applications: myApps.length,
      },
    };
  });

  return NextResponse.json({ date: today, rows, defaults: DEFAULT_DAILY });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    team_member_id?: string;
    calls_target?: number;
    connected_calls_target?: number;
    qualified_leads_target?: number;
    documents_target?: number;
    applications_target?: number;
    monthly_target_amount?: number;
  } | null;

  if (!body?.team_member_id) {
    return NextResponse.json({ error: 'team_member_id is required.' }, { status: 400 });
  }

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const calls_target = Math.max(0, Math.round(Number(body.calls_target ?? 50)));
  const connected_calls_target = Math.max(0, Math.round(Number(body.connected_calls_target ?? 25)));
  const qualified_leads_target = Math.max(0, Math.round(Number(body.qualified_leads_target ?? 10)));
  const documents_target = Math.max(0, Math.round(Number(body.documents_target ?? 5)));
  const applications_target = Math.max(0, Math.round(Number(body.applications_target ?? 3)));

  await sb.from('daily_sales_targets').delete().eq('team_member_id', body.team_member_id);
  const { error } = await sb.from('daily_sales_targets').insert({
    team_member_id: body.team_member_id,
    calls_target,
    connected_calls_target,
    qualified_leads_target,
    documents_target,
    applications_target,
    created_by: auth.session.login_id,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (body.monthly_target_amount !== undefined) {
    await sb
      .from('team_members')
      .update({
        monthly_target_amount: Math.max(0, Number(body.monthly_target_amount) || 0),
        daily_call_target: calls_target,
      })
      .eq('id', body.team_member_id);
  }

  await sb.from('audit_logs').insert({
    actor_user_id: auth.session.uid,
    actor_login_id: auth.session.login_id,
    action: 'Daily Sales Targets Updated',
    entity: 'daily_sales_targets',
    entity_id: body.team_member_id,
    details: { calls_target, connected_calls_target, qualified_leads_target, documents_target, applications_target },
  });

  return NextResponse.json({ ok: true });
}
