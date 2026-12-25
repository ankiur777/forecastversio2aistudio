import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const globalForSecurity = globalThis as unknown as {
  __vfRateLimitBuckets?: Map<string, Bucket>;
};

function getBuckets(): Map<string, Bucket> {
  if (!globalForSecurity.__vfRateLimitBuckets) {
    globalForSecurity.__vfRateLimitBuckets = new Map();
  }
  return globalForSecurity.__vfRateLimitBuckets;
}

/**
 * Lightweight in-memory fixed-window rate limiter keyed by scope + identifier.
 * Keeps memory bounded by pruning expired buckets when map grows large.
 * For multi-region/serverless enforcement at edge scale, pair with Vercel Firewall / Upstash Redis.
 */
export function checkRateLimit(
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const buckets = getBuckets();
  const now = Date.now();

  if (buckets.size > 5000) {
    buckets.forEach((b, k) => {
      if (b.resetAt <= now) buckets.delete(k);
    });
  }

  const key = `${scope}:${identifier.toLowerCase().slice(0, 128)}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt,
      retryAfterSeconds: 0,
    };
  }

  if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      resetAt: current.resetAt,
      retryAfterSeconds,
    };
  }

  current.count += 1;
  buckets.set(key, current);
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
    retryAfterSeconds: 0,
  };
}

export function rateLimitResponse(result: RateLimitResult, message?: string): NextResponse {
  return NextResponse.json(
    {
      error:
        message ||
        `Too many requests. Please wait ${result.retryAfterSeconds} seconds before trying again.`,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfterSeconds),
        'X-RateLimit-Remaining': '0',
      },
    }
  );
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export function getUserAgent(req: Request): string {
  return (req.headers.get('user-agent') || '').slice(0, 300);
}

export function timingSafeCompare(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export type PasswordValidationResult = {
  valid: boolean;
  error?: string;
};

/**
 * Strong password policy for new credentials, resets, and invitations.
 * Login itself does NOT enforce this so existing accounts remain able to sign in.
 */
export function validateStrongPassword(password: string): PasswordValidationResult {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, error: 'Password must be at least 10 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must include both uppercase and lowercase letters.' };
  }
  if (!/\d/.test(password)) {
    return { valid: false, error: 'Password must include at least one number.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Password must include at least one special character (e.g., !@#$%).' };
  }
  return { valid: true };
}

export function maskPan(pan: string | null | undefined): string | null {
  if (!pan) return null;
  const clean = pan.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length < 4) return 'XXXX';
  return `${'X'.repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

export function maskAadhaar(aadhaar: string | null | undefined): string | null {
  if (!aadhaar) return null;
  const digits = aadhaar.replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function maskMobile(mobile: string | null | undefined): string | null {
  if (!mobile) return null;
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX';
  return `${'X'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export function sanitizeFilename(name: string, maxLen = 100): string {
  const base = name.split(/[/\\]/).pop() || 'document';
  const cleaned = base
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim();
  return (cleaned || 'document').slice(0, maxLen);
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SENSITIVE_META_KEY_RE =
  /password|secret|token|cookie|authorization|api_?key|service_?role|private_?key|otp|aadhaar|pan_number|account_number|raw_body|card/i;

export function sanitizeAuditMetadata(
  meta: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta).slice(0, 25)) {
    if (SENSITIVE_META_KEY_RE.test(k)) {
      out[k] = '[redacted]';
      continue;
    }
    if (typeof v === 'string') {
      out[k] = v.slice(0, 240);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v;
    } else if (Array.isArray(v)) {
      out[k] = v.slice(0, 10).map((x) => (typeof x === 'string' ? x.slice(0, 80) : x));
    }
  }
  return out;
}

export function safeErrorMessage(err: unknown, fallback = 'Request could not be completed.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  // Never expose stack traces, SQL internals, env var secrets, or Postgres table details
  if (/stack|syntax error|relation "|column "|violates|postgres|jwt|secret|service_role|pgrst|enotfound|econnrefused|fetch failed/i.test(raw)) {
    return fallback;
  }
  return raw.slice(0, 180);
}

export type SecurityEventInput = {
  db: SupabaseClient | null;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  result: 'success' | 'failure' | 'blocked';
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
};

/**
 * Best-effort immutable security audit logger.
 * Tries public.security_audit_logs first; never throws or blocks user flows if migration is pending.
 */
export async function logSecurityEvent(input: SecurityEventInput): Promise<void> {
  if (!input.db) return;
  try {
    const cleanMeta = sanitizeAuditMetadata(input.metadata);
    const ipHash =
      input.ipAddress && input.ipAddress !== 'unknown'
        ? crypto.createHash('sha256').update(input.ipAddress).digest('hex').slice(0, 16)
        : null;

    const payload = {
      actor_user_id: input.actorUserId || null,
      actor_email: input.actorEmail ? input.actorEmail.slice(0, 160) : null,
      actor_role: input.actorRole ? input.actorRole.slice(0, 48) : null,
      action: input.action.slice(0, 80),
      resource_type: input.resourceType ? input.resourceType.slice(0, 64) : null,
      resource_id: input.resourceId ? input.resourceId.slice(0, 128) : null,
      result: input.result,
      ip_address: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
      ip_hash: ipHash,
      user_agent: input.userAgent ? input.userAgent.slice(0, 300) : null,
      metadata: cleanMeta,
    };

    const { error } = await input.db.from('security_audit_logs').insert(payload);
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      // Migration pending — silently skip without breaking primary request flow
      return;
    }
  } catch {
    // Audit logging must never crash the primary action
  }
}

export async function readBoundedTextBody(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; response: NextResponse }> {
  const lenHeader = req.headers.get('content-length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Request payload is too large.' }, { status: 413 }),
      };
    }
  }
  const text = await req.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Request payload is too large.' }, { status: 413 }),
    };
  }
  return { ok: true, text };
}
