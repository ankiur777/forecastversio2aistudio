import { NextResponse } from 'next/server';
import { createAnonSupabase, isMissingRpcError, verifyCsrf } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    token?: string;
    new_password?: string;
  } | null;

  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : '';

  if (!token) {
    return NextResponse.json({ error: 'Invitation or reset token is missing.' }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters long.' }, { status: 400 });
  }

  const supabase = createAnonSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { data, error } = await supabase.rpc('vf_set_password_from_token', {
    p_token: token,
    p_new_password: newPassword,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return NextResponse.json({ error: 'Database setup required.' }, { status: 503 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.out_error) {
    return NextResponse.json({ error: row?.out_error || 'Could not redeem link.' }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    login_id: row.out_login_id,
    role: row.out_role,
  });
}
