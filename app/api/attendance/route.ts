import { NextResponse } from 'next/server';
import { createUserSupabase, isAdmin, isMissingRpcError, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const todayDate = () => new Date().toISOString().slice(0, 10);

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const url = new URL(req.url);
  const dateFilter = url.searchParams.get('date');
  const monthFilter = url.searchParams.get('month'); // YYYY-MM

  let query = sb
    .from('attendance_records')
    .select('*, team_members(id, name, employee_id, login_id, designation, is_active)')
    .order('attendance_date', { ascending: false })
    .limit(500);

  if (!isAdmin(auth.session)) {
    if (!auth.session.team_member_id) {
      return NextResponse.json({ records: [], members: [] });
    }
    query = query.eq('team_member_id', auth.session.team_member_id);
  }

  if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    query = query.eq('attendance_date', dateFilter);
  } else if (monthFilter && /^\d{4}-\d{2}$/.test(monthFilter)) {
    query = query.gte('attendance_date', `${monthFilter}-01`).lte('attendance_date', `${monthFilter}-31`);
  }

  const [recRes, memRes] = await Promise.all([
    query,
    isAdmin(auth.session)
      ? sb.from('team_members').select('id, name, employee_id, login_id, role, is_active').neq('role', 'Super Admin').order('name')
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (recRes.error) {
    if (isMissingRpcError(recRes.error)) {
      return NextResponse.json({ error: 'Run the SQL migration to create attendance_records.', db_setup_required: true }, { status: 503 });
    }
    return NextResponse.json({ error: recRes.error.message }, { status: 400 });
  }

  return NextResponse.json({
    records: recRes.data || [],
    members: memRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as {
    action?: 'check_in' | 'check_out' | 'mark';
    team_member_id?: string;
    attendance_date?: string;
    status?: 'Present' | 'Absent' | 'Half Day' | 'Leave';
    notes?: string;
  } | null;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const action = body?.action || 'check_in';
  const adminCaller = isAdmin(auth.session);
  const targetMemberId = adminCaller && body?.team_member_id ? body.team_member_id : auth.session.team_member_id;

  if (!targetMemberId) {
    return NextResponse.json({ error: 'No employee profile linked to this account.' }, { status: 400 });
  }
  if (!adminCaller && body?.team_member_id && body.team_member_id !== auth.session.team_member_id) {
    return NextResponse.json({ error: 'You can only update your own attendance.' }, { status: 403 });
  }

  const attendanceDate =
    adminCaller && body?.attendance_date && /^\d{4}-\d{2}-\d{2}$/.test(body.attendance_date)
      ? body.attendance_date
      : todayDate();

  if (action === 'mark') {
    if (!adminCaller) {
      return NextResponse.json({ error: 'Only Main Admin can manually override attendance status.' }, { status: 403 });
    }
    const status = ['Present', 'Absent', 'Half Day', 'Leave'].includes(body?.status || '')
      ? body!.status!
      : 'Present';

    const { data, error } = await sb
      .from('attendance_records')
      .upsert(
        {
          team_member_id: targetMemberId,
          attendance_date: attendanceDate,
          status,
          notes: typeof body?.notes === 'string' ? body.notes.trim() || null : null,
          marked_by: auth.session.login_id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'team_member_id,attendance_date' }
      )
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ record: data });
  }

  const nowIso = new Date().toISOString();
  const existingRes = await sb
    .from('attendance_records')
    .select('*')
    .eq('team_member_id', targetMemberId)
    .eq('attendance_date', attendanceDate)
    .maybeSingle();

  if (action === 'check_in') {
    if (existingRes.data?.check_in_at) {
      return NextResponse.json({ error: 'Already checked in for today.' }, { status: 400 });
    }
    const { data, error } = await sb
      .from('attendance_records')
      .upsert(
        {
          team_member_id: targetMemberId,
          attendance_date: attendanceDate,
          check_in_at: nowIso,
          status: 'Present',
          marked_by: auth.session.login_id,
          updated_at: nowIso,
        },
        { onConflict: 'team_member_id,attendance_date' }
      )
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ record: data });
  }

  // check_out
  if (!existingRes.data?.check_in_at) {
    return NextResponse.json({ error: 'Please check in before checking out.' }, { status: 400 });
  }
  const checkInMs = new Date(existingRes.data.check_in_at).getTime();
  const hours = Math.max(0, Number(((Date.now() - checkInMs) / 3600000).toFixed(2)));
  const derivedStatus = hours > 0 && hours < 4 ? 'Half Day' : 'Present';

  const { data, error } = await sb
    .from('attendance_records')
    .update({
      check_out_at: nowIso,
      working_hours: hours,
      status: existingRes.data.status === 'Leave' ? 'Leave' : derivedStatus,
      updated_at: nowIso,
    })
    .eq('id', existingRes.data.id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ record: data });
}
