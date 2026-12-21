import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  '';

export const SESSION_COOKIE_NAME = 'vf_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

// In-memory fallback key kept only in server memory (never hardcoded or sent to browser)
const globalForAuth = globalThis as unknown as { __vfSessionKey?: Buffer };

function getSessionKey(): Buffer {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!globalForAuth.__vfSessionKey) {
    globalForAuth.__vfSessionKey = crypto.randomBytes(32);
  }
  return globalForAuth.__vfSessionKey;
}

export type AppRole = 'Super Admin' | 'Sales Manager' | 'Sales Executive';

export type SessionUser = {
  uid: string;
  auth_uid: string;
  login_id: string;
  email: string;
  role: AppRole;
  team_member_id: string | null;
  name: string;
  employee_id: string | null;
  designation: string | null;
  department: string | null;
  must_change_password: boolean;
};

type EncryptedSessionPayload = SessionUser & {
  sb_at: string; // Real Supabase Auth JWT (never exposed to browser JS)
  exp: number;
};

function encryptSession(payload: EncryptedSessionPayload): string {
  const key = getSessionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const enc = Buffer.concat([cipher.update(json), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

function decryptSession(token: string): EncryptedSessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const enc = Buffer.from(parts[2], 'base64url');
    const key = getSessionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(dec) as EncryptedSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!parsed.uid || !parsed.sb_at || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionToken(user: SessionUser, supabaseAccessToken: string): string {
  return encryptSession({
    ...user,
    sb_at: supabaseAccessToken,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  });
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getSessionFromRequest(req: Request): EncryptedSessionPayload | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    const parsed = decryptSession(bearer);
    if (parsed) return parsed;
  }
  const cookieToken = parseCookieHeader(req.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (cookieToken) {
    return decryptSession(cookieToken);
  }
  return null;
}

export function toPublicUser(session: EncryptedSessionPayload): SessionUser {
  return {
    uid: session.uid,
    auth_uid: session.auth_uid,
    login_id: session.login_id,
    email: session.email,
    role: session.role,
    team_member_id: session.team_member_id,
    name: session.name,
    employee_id: session.employee_id,
    designation: session.designation,
    department: session.department,
    must_change_password: session.must_change_password,
  };
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: NextResponse): void {
  res.headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function verifyCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers.get('authorization')?.toLowerCase().startsWith('bearer ')) return true;
  if (req.headers.get('x-requested-with') === 'vidhata-app') return true;
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = req.headers.get('host');
    return originHost === forwardedHost || originHost === host;
  } catch {
    return false;
  }
}

export function createAnonSupabase(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as SupabaseClient;
}

export function createUserSupabase(accessToken: string): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as SupabaseClient;
}

export function isMissingRpcError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST202' ||
    err.code === 'PGRST205' ||
    err.code === '42883' ||
    err.code === '42P01' ||
    /could not find the (function|table)/i.test(err.message || '')
  );
}

export function isAdmin(session: EncryptedSessionPayload | null): boolean {
  return Boolean(session && session.role === 'Super Admin');
}

export function requireAuth(req: Request): { session: EncryptedSessionPayload } | { response: NextResponse } {
  if (!verifyCsrf(req)) {
    return { response: NextResponse.json({ error: 'Request origin check failed.' }, { status: 403 }) };
  }
  const session = getSessionFromRequest(req);
  if (!session) {
    return { response: NextResponse.json({ error: 'Please sign in to continue.' }, { status: 401 }) };
  }
  return { session };
}

export function requireAdmin(req: Request): { session: EncryptedSessionPayload } | { response: NextResponse } {
  const auth = requireAuth(req);
  if ('response' in auth) return auth;
  if (!isAdmin(auth.session)) {
    return {
      response: NextResponse.json({ error: 'Main Admin access is required.' }, { status: 403 }),
    };
  }
  return auth;
}
