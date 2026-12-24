import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_DIRECTIONS = new Set(['Incoming', 'Outgoing']);
const VALID_OUTCOMES = new Set([
  'Connected',
  'Not Answered',
  'Busy',
  'Switched Off',
  'Wrong Number',
  'Interested',
  'Callback Requested',
  'Not Interested',
  'No Answer',
  'Documents Promised',
  'Converted',
]);
const VALID_INTEREST = new Set(['Hot', 'Warm', 'Cold', 'High', 'Medium', 'Low']);
const VALID_FU_STATUS = new Set(['Pending', 'Completed', 'Rescheduled', 'Not Required']);

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42703' || /column .* does not exist/i.test(err.message || '');
}

type CallRow = {
  id: string;
  lead_id: string;
  call_date: string;
  direction: string;
  outcome: string;
  interest_level: string;
  summary: string;
  next_action: string | null;
  next_follow_up_date: string | null;
  customer_mobile?: string | null;
  employee_id?: string | null;
  employee_name?: string | null;
  call_purpose?: string | null;
  loan_category?: string | null;
  follow_up_status?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at?: string | null;
  leads?:
    | { id: string; customer_name: string; mobile: string; loan_category: string; assigned_to: string | null }
    | Array<{ id: string; customer_name: string; mobile: string; loan_category: string; assigned_to: string | null }>
    | null;
};

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const url = new URL(req.url);
  const leadId = url.searchParams.get('lead_id')?.trim() || '';
  const employeeParam = url.searchParams.get('employee_id')?.trim() || '';
  const fromDate = url.searchParams.get('from')?.trim() || '';
  const toDate = url.searchParams.get('to')?.trim() || '';
  const customerSearch = url.searchParams.get('q')?.trim().toLowerCase() || '';

  const fullSelect =
    'id, lead_id, call_date, direction, outcome, interest_level, summary, next_action, next_follow_up_date, customer_mobile, employee_id, employee_name, call_purpose, loan_category, follow_up_status, created_by, created_at, updated_at, leads(id, customer_name, mobile, loan_category, assigned_to)';
  const legacySelect =
    'id, lead_id, call_date, direction, outcome, interest_level, summary, next_action, next_follow_up_date, created_by, created_at, leads(id, customer_name, mobile, loan_category, assigned_to)';

  const buildQuery = (selectCols: string, includeNewFilters: boolean) => {
    let q = sb.from('call_logs').select(selectCols).order('call_date', { ascending: false }).limit(500);
    if (leadId && UUID_RE.test(leadId)) {
      q = q.eq('lead_id', leadId);
    }
    if (fromDate) {
      q = q.gte('call_date', `${fromDate}T00:00:00.000Z`);
    }
    if (toDate) {
      q = q.lte('call_date', `${toDate}T23:59:59.999Z`);
    }
    if (includeNewFilters) {
      if (adminCaller && employeeParam && UUID_RE.test(employeeParam)) {
        q = q.eq('employee_id', employeeParam);
      } else if (!adminCaller && session.team_member_id) {
        q = q.or(`employee_id.eq.${session.team_member_id},created_by.eq.${session.uid}`);
      }
    } else if (!adminCaller) {
      q = q.eq('created_by', session.uid);
    }
    return q;
  };

  let usedFallback = false;
  let res = await buildQuery(fullSelect, true);
  if (res.error && isMissingColumnError(res.error)) {
    usedFallback = true;
    res = await buildQuery(legacySelect, false);
  }
  if (res.error) {
    return NextResponse.json({ error: res.error.message }, { status: 400 });
  }

  let rows = (res.data || []) as unknown as CallRow[];

  // Extra RBAC guard: ensure non-admin only sees calls for their assigned leads or calls they created
  if (!adminCaller) {
    rows = rows.filter((r) => {
      const lead = Array.isArray(r.leads) ? r.leads[0] : r.leads;
      return (
        r.created_by === session.uid ||
        (session.team_member_id && r.employee_id === session.team_member_id) ||
        (session.team_member_id && lead?.assigned_to === session.team_member_id)
      );
    });
  }

  if (customerSearch) {
    rows = rows.filter((r) => {
      const lead = Array.isArray(r.leads) ? r.leads[0] : r.leads;
      const hay = [
        lead?.customer_name || '',
        lead?.mobile || '',
        r.customer_mobile || '',
        r.summary || '',
        r.employee_name || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(customerSearch);
    });
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const totalCalls = rows.length;
  const connectedCalls = rows.filter((r) =>
    ['Connected', 'Interested', 'Callback Requested', 'Documents Promised', 'Converted'].includes(r.outcome)
  ).length;
  const missedCalls = rows.filter((r) =>
    ['Not Answered', 'No Answer', 'Busy', 'Switched Off', 'Wrong Number'].includes(r.outcome)
  ).length;
  const dailyCalls = rows.filter((r) => (r.call_date || '').slice(0, 10) === todayStr).length;
  const followupsCompleted = rows.filter((r) => r.follow_up_status === 'Completed').length;
  const pendingFollowups = rows.filter(
    (r) =>
      r.follow_up_status === 'Pending' ||
      (r.next_follow_up_date && r.follow_up_status !== 'Completed' && r.follow_up_status !== 'Not Required')
  ).length;

  const latestCall = rows[0] || null;
  const nextFollowupRow = rows
    .filter((r) => r.next_follow_up_date && r.follow_up_status !== 'Completed' && r.follow_up_status !== 'Not Required')
    .sort((a, b) => (a.next_follow_up_date || '').localeCompare(b.next_follow_up_date || ''))[0];

  const [membersRes, leadsListRes] = await Promise.all([
    adminCaller
      ? sb.from('team_members').select('id, name, employee_id').neq('role', 'Super Admin').order('name')
      : Promise.resolve({ data: [], error: null }),
    leadId
      ? Promise.resolve({ data: [], error: null })
      : (() => {
          let lq = sb.from('leads').select('id, customer_name, mobile, loan_category').eq('is_archived', false).order('customer_name').limit(200);
          if (!adminCaller && session.team_member_id) {
            lq = lq.eq('assigned_to', session.team_member_id);
          }
          return lq;
        })(),
  ]);

  return NextResponse.json({
    calls: rows,
    migration_pending: usedFallback,
    analytics: {
      total_calls: totalCalls,
      daily_calls: dailyCalls,
      connected_calls: connectedCalls,
      missed_calls: missedCalls,
      connection_rate: totalCalls > 0 ? Math.round((connectedCalls / totalCalls) * 100) : 0,
      followups_completed: followupsCompleted,
      pending_followups: pendingFollowups,
      last_contact_date: latestCall?.call_date || null,
      last_call_notes: latestCall?.summary || null,
      last_employee_name: latestCall?.employee_name || null,
      next_follow_up_date: nextFollowupRow?.next_follow_up_date || null,
    },
    members: membersRes.data || [],
    leads: leadsListRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const leadId = typeof body.lead_id === 'string' ? body.lead_id.trim() : '';
  if (!UUID_RE.test(leadId)) {
    return NextResponse.json({ error: 'Please select a valid customer lead.' }, { status: 400 });
  }

  // Verify access to lead
  let leadQuery = sb
    .from('leads')
    .select('id, customer_name, mobile, loan_category, assigned_to')
    .eq('id', leadId);
  if (!adminCaller) {
    leadQuery = leadQuery.eq('assigned_to', session.team_member_id || '00000000-0000-0000-0000-000000000000');
  }
  const { data: lead, error: leadErr } = await leadQuery.maybeSingle();
  if (leadErr) return NextResponse.json({ error: leadErr.message }, { status: 400 });
  if (!lead) return NextResponse.json({ error: 'Customer lead not found or not accessible.' }, { status: 404 });

  const direction = VALID_DIRECTIONS.has(String(body.direction || '')) ? String(body.direction) : 'Outgoing';
  const outcome = VALID_OUTCOMES.has(String(body.outcome || '')) ? String(body.outcome) : 'Connected';
  const interestLevel = VALID_INTEREST.has(String(body.interest_level || '')) ? String(body.interest_level) : 'Warm';
  const followUpStatus = VALID_FU_STATUS.has(String(body.follow_up_status || ''))
    ? String(body.follow_up_status)
    : body.next_follow_up_date
      ? 'Pending'
      : 'Not Required';

  const summary = String(body.summary || body.call_notes || '').trim();
  if (!summary) {
    return NextResponse.json({ error: 'Call notes are required.' }, { status: 400 });
  }

  const callDateRaw = typeof body.call_date === 'string' && body.call_date.trim() ? body.call_date.trim() : new Date().toISOString();
  const nextFollowUpRaw =
    typeof body.next_follow_up_date === 'string' && body.next_follow_up_date.trim()
      ? body.next_follow_up_date.trim()
      : null;

  const basePayload = {
    lead_id: lead.id,
    call_date: callDateRaw,
    direction,
    outcome,
    interest_level: interestLevel,
    summary: summary.slice(0, 2000),
    next_action: typeof body.next_action === 'string' && body.next_action.trim() ? body.next_action.trim().slice(0, 300) : null,
    next_follow_up_date: nextFollowUpRaw,
    created_by: session.uid,
  };

  const extendedPayload = {
    ...basePayload,
    customer_mobile: String(body.customer_mobile || lead.mobile || '').trim() || null,
    employee_id: session.team_member_id || lead.assigned_to || null,
    employee_name: session.name || session.login_id,
    call_purpose: typeof body.call_purpose === 'string' && body.call_purpose.trim() ? body.call_purpose.trim().slice(0, 120) : null,
    loan_category: typeof body.loan_category === 'string' && body.loan_category.trim() ? body.loan_category.trim().slice(0, 100) : lead.loan_category,
    follow_up_status: followUpStatus,
  };

  let insertRes = await sb.from('call_logs').insert(extendedPayload).select('*').single();
  if (insertRes.error && isMissingColumnError(insertRes.error)) {
    insertRes = await sb.from('call_logs').insert(basePayload).select('*').single();
  }
  if (insertRes.error) {
    return NextResponse.json({ error: insertRes.error.message }, { status: 400 });
  }

  // Keep lead's next follow-up date and reminder synced when provided
  if (nextFollowUpRaw) {
    const dueDateOnly = nextFollowUpRaw.slice(0, 10);
    await sb
      .from('leads')
      .update({
        next_follow_up_date: dueDateOnly,
        updated_at: new Date().toISOString(),
      })
      .eq('id', lead.id);

    if (followUpStatus === 'Pending') {
      await sb.from('follow_up_reminders').insert({
        lead_id: lead.id,
        due_date: dueDateOnly,
        follow_up_type: 'Call',
        description: `${body.call_purpose ? `${String(body.call_purpose)}: ` : ''}${summary.slice(0, 200)}`,
        status: 'Pending',
        assigned_to: session.team_member_id || lead.assigned_to || null,
        created_by: session.uid,
      });
    }
  }

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Call Logged',
    entity: 'call_logs',
    entity_id: insertRes.data?.id || null,
    details: { lead_id: lead.id, direction, outcome, interest_level: interestLevel, follow_up_status: followUpStatus },
  });

  return NextResponse.json({ ok: true, call: insertRes.data });
}

export async function PATCH(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Valid call log ID is required.' }, { status: 400 });
  }

  const { data: existing, error: exErr } = await sb
    .from('call_logs')
    .select('id, created_by, employee_id')
    .eq('id', id)
    .maybeSingle();

  if (exErr && isMissingColumnError(exErr)) {
    const legacyEx = await sb.from('call_logs').select('id, created_by').eq('id', id).maybeSingle();
    if (!legacyEx.data) return NextResponse.json({ error: 'Call log not found.' }, { status: 404 });
    if (!adminCaller && legacyEx.data.created_by !== session.uid) {
      return NextResponse.json({ error: 'You can only edit your own call logs.' }, { status: 403 });
    }
  } else {
    if (!existing) return NextResponse.json({ error: 'Call log not found.' }, { status: 404 });
    if (
      !adminCaller &&
      existing.created_by !== session.uid &&
      (!session.team_member_id || existing.employee_id !== session.team_member_id)
    ) {
      return NextResponse.json({ error: 'You can only edit your own call logs.' }, { status: 403 });
    }
  }

  const updates: Record<string, unknown> = {};
  if (body?.direction && VALID_DIRECTIONS.has(String(body.direction))) updates.direction = String(body.direction);
  if (body?.outcome && VALID_OUTCOMES.has(String(body.outcome))) updates.outcome = String(body.outcome);
  if (body?.interest_level && VALID_INTEREST.has(String(body.interest_level))) updates.interest_level = String(body.interest_level);
  if (typeof body?.summary === 'string' && body.summary.trim()) updates.summary = body.summary.trim().slice(0, 2000);
  if (body?.next_action !== undefined) updates.next_action = typeof body.next_action === 'string' && body.next_action.trim() ? body.next_action.trim().slice(0, 300) : null;
  if (body?.next_follow_up_date !== undefined) {
    updates.next_follow_up_date = typeof body.next_follow_up_date === 'string' && body.next_follow_up_date.trim() ? body.next_follow_up_date.trim() : null;
  }

  const extendedUpdates: Record<string, unknown> = { ...updates, updated_at: new Date().toISOString() };
  if (body?.call_purpose !== undefined) {
    extendedUpdates.call_purpose = typeof body.call_purpose === 'string' && body.call_purpose.trim() ? body.call_purpose.trim().slice(0, 120) : null;
  }
  if (body?.follow_up_status && VALID_FU_STATUS.has(String(body.follow_up_status))) {
    extendedUpdates.follow_up_status = String(body.follow_up_status);
  }
  if (body?.loan_category !== undefined) {
    extendedUpdates.loan_category = typeof body.loan_category === 'string' && body.loan_category.trim() ? body.loan_category.trim().slice(0, 100) : null;
  }

  let updRes = await sb.from('call_logs').update(extendedUpdates).eq('id', id).select('*').single();
  if (updRes.error && isMissingColumnError(updRes.error)) {
    updRes = await sb.from('call_logs').update(updates).eq('id', id).select('*').single();
  }
  if (updRes.error) return NextResponse.json({ error: updRes.error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Call Log Updated',
    entity: 'call_logs',
    entity_id: id,
    details: extendedUpdates,
  });

  return NextResponse.json({ ok: true, call: updRes.data });
}

export async function DELETE(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  if (!isAdmin(session)) {
    return NextResponse.json({ error: 'Only Main Admin can delete call logs.' }, { status: 403 });
  }

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Valid call log ID is required.' }, { status: 400 });

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { error } = await sb.from('call_logs').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Call Log Deleted',
    entity: 'call_logs',
    entity_id: id,
  });

  return NextResponse.json({ ok: true });
}
