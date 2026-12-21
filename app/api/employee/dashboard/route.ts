import { NextResponse } from 'next/server';
import { createUserSupabase, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const memberId = auth.session.team_member_id;
  if (!memberId) {
    return NextResponse.json({ error: 'No employee profile linked to this account.' }, { status: 404 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [memberRes, leadsRes, callsRes, followupsRes, docsRes, appsRes, commRes, targetRes, attendanceRes, tasksRes] =
    await Promise.all([
      sb.from('team_members').select('*').eq('id', memberId).maybeSingle(),
      sb.from('leads').select('id, customer_name, mobile, loan_category, required_loan_amount, status, priority, next_follow_up_date, created_at').eq('assigned_to', memberId).eq('is_archived', false).order('updated_at', { ascending: false }),
      sb.from('call_logs').select('id, lead_id, call_date, outcome').gte('call_date', monthStart),
      sb.from('follow_up_reminders').select('id, lead_id, due_date, status').eq('status', 'Pending').lte('due_date', today),
      sb.from('customer_documents').select('id, lead_id, created_at').gte('created_at', `${monthStart}T00:00:00`),
      sb.from('loan_applications').select('id, lead_id, application_status, approved_amount, created_at'),
      sb.from('commission_records').select('id, expected_commission, approved_commission, paid_commission, status').eq('salesperson_id', memberId),
      sb.from('daily_sales_targets').select('*').eq('team_member_id', memberId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      sb.from('attendance_records').select('*').eq('team_member_id', memberId).eq('attendance_date', today).maybeSingle(),
      sb.from('tasks').select('id, title, due_date, priority, status').eq('assigned_to', memberId).in('status', ['Pending', 'In Progress']).order('due_date', { ascending: true }).limit(8),
    ]);

  const myLeads = leadsRes.data || [];
  const myLeadIds = new Set(myLeads.map((l: { id: string }) => l.id));

  const myCalls = (callsRes.data || []).filter((c: { lead_id: string }) => myLeadIds.has(c.lead_id));
  const myCallsToday = myCalls.filter((c: { call_date: string }) => c.call_date === today);
  const myConnected = myCalls.filter((c: { outcome: string }) => c.outcome === 'Connected');
  const myConnectedToday = myCallsToday.filter((c: { outcome: string }) => c.outcome === 'Connected');
  const followUpsDue = (followupsRes.data || []).filter((f: { lead_id: string }) => myLeadIds.has(f.lead_id)).length;
  const qualifiedLeads = myLeads.filter((l: { status: string }) =>
    ['Interested', 'Documents Pending', 'Documents Received', 'Eligibility Checked', 'Bank Recommended', 'Application Submitted', 'Login Completed', 'Under Bank Processing', 'Sanctioned', 'Disbursement Pending', 'Disbursed'].includes(l.status)
  ).length;
  const myDocs = (docsRes.data || []).filter((d: { lead_id: string }) => myLeadIds.has(d.lead_id));
  const myDocsToday = myDocs.filter((d: { created_at: string }) => d.created_at.slice(0, 10) === today);
  const myApps = (appsRes.data || []).filter((a: { lead_id: string }) => myLeadIds.has(a.lead_id));
  const myAppsToday = myApps.filter((a: { created_at: string }) => a.created_at.slice(0, 10) === today);
  const sanctions = myApps.filter((a: { application_status: string }) => a.application_status === 'Sanctioned' || a.application_status === 'Disbursed').length;
  const disbursements = myApps.filter((a: { application_status: string }) => a.application_status === 'Disbursed');
  const disbursedAmount = disbursements.reduce((s: number, a: { approved_amount: number | null }) => s + Number(a.approved_amount || 0), 0);

  const commissions = commRes.data || [];
  const expectedCommission = commissions.reduce((s: number, c: { expected_commission: number }) => s + Number(c.expected_commission || 0), 0);
  const approvedCommission = commissions.reduce((s: number, c: { approved_commission: number | null }) => s + Number(c.approved_commission || 0), 0);
  const paidCommission = commissions.reduce((s: number, c: { paid_commission: number }) => s + Number(c.paid_commission || 0), 0);

  const monthlyTarget = Number(memberRes.data?.monthly_target_amount || 0);
  const monthlyAchievementPct = monthlyTarget > 0 ? Math.min(100, Math.round((disbursedAmount / monthlyTarget) * 100)) : 0;

  return NextResponse.json({
    date: today,
    profile: memberRes.data,
    metrics: {
      assigned_leads: myLeads.length,
      calls_made: myCalls.length,
      calls_today: myCallsToday.length,
      connected_calls: myConnected.length,
      connected_today: myConnectedToday.length,
      followups_due: followUpsDue,
      qualified_leads: qualifiedLeads,
      documents_collected: myDocs.length,
      documents_today: myDocsToday.length,
      applications_submitted: myApps.length,
      applications_today: myAppsToday.length,
      sanctions_received: sanctions,
      disbursements: disbursements.length,
      disbursed_amount: disbursedAmount,
      monthly_target: monthlyTarget,
      monthly_achievement_pct: monthlyAchievementPct,
      expected_commission: expectedCommission,
      approved_commission: approvedCommission,
      paid_commission: paidCommission,
      pending_commission: Math.max(0, expectedCommission - paidCommission),
    },
    targets: {
      calls_target: Number(targetRes.data?.calls_target ?? 50),
      connected_calls_target: Number(targetRes.data?.connected_calls_target ?? 25),
      qualified_leads_target: Number(targetRes.data?.qualified_leads_target ?? 10),
      documents_target: Number(targetRes.data?.documents_target ?? 5),
      applications_target: Number(targetRes.data?.applications_target ?? 3),
    },
    attendance_today: attendanceRes.data || null,
    recent_leads: myLeads.slice(0, 8),
    pending_tasks: tasksRes.data || [],
  });
}
