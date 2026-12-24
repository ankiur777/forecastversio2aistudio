import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { redactSensitiveInline } from './document-extraction';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes per user/feature/input hash
const MAX_CACHE_ENTRIES = 200;

type CacheEntry = { expiresAt: number; value: unknown };

const globalForAi = globalThis as unknown as {
  __vfAiCache?: Map<string, CacheEntry>;
  __vfGeminiClient?: { keyHash: string; client: GoogleGenAI };
};

function getCache(): Map<string, CacheEntry> {
  if (!globalForAi.__vfAiCache) {
    globalForAi.__vfAiCache = new Map();
  }
  return globalForAi.__vfAiCache;
}

export function buildAiCacheKey(parts: unknown[]): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(parts))
    .digest('hex')
    .slice(0, 32);
}

export function readAiCache<T>(key: string): T | null {
  const cache = getCache();
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function writeAiCache<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): void {
  const cache = getCache();
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

export function isGeminiConfigured(): boolean {
  return Boolean((process.env.GEMINI_API_KEY || '').trim());
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
  if (globalForAi.__vfGeminiClient && globalForAi.__vfGeminiClient.keyHash === keyHash) {
    return globalForAi.__vfGeminiClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  globalForAi.__vfGeminiClient = { keyHash, client };
  return client;
}

/**
 * Strips raw PAN, Aadhaar, long bank account numbers, email addresses, and phone numbers
 * before text leaves the server for AI processing.
 */
export function sanitizeForAiPrompt(input: string | null | undefined, maxLen = 600): string {
  if (!input) return '';
  let out = redactSensitiveInline(String(input));
  // Mask 10-12 digit phone numbers (preserving nothing sensitive)
  out = out.replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[mobile redacted]');
  // Mask 11-18 digit bank account-like numbers
  out = out.replace(/\b\d{11,18}\b/g, (m) => `XXXX${m.slice(-4)}`);
  // Mask email addresses
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email redacted]');
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function extractErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; statusCode?: number; message?: string };
    if (typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600) return anyErr.status;
    if (typeof anyErr.statusCode === 'number' && anyErr.statusCode >= 400 && anyErr.statusCode < 600) return anyErr.statusCode;
    const msg = anyErr.message || '';
    if (/429|quota|rate limit/i.test(msg)) return 429;
    if (/401|403|api key|permission/i.test(msg)) return 403;
    if (/404|not found/i.test(msg)) return 404;
  }
  return 502;
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const status = extractErrorStatus(err);
  const raw = err instanceof Error ? err.message : 'AI service request failed.';
  if (status === 403 || /api key not valid/i.test(raw)) {
    return {
      status: 503,
      message: 'AI service could not authenticate. Verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'AI rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return { status, message: redactSensitiveInline(raw).slice(0, 220) };
}

export async function generateStructuredJson<T>(options: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
}): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const client = getGeminiClient();
  if (!client) {
    return {
      ok: false,
      status: 503,
      error: 'AI features require GEMINI_API_KEY to be configured on the server (Settings > Secrets).',
    };
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: options.systemInstruction,
        input: options.prompt,
        generation_config: {
          thinking_level: options.thinkingLevel || 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: options.schema,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return { ok: false, status: 502, error: 'AI returned an empty response. Please try again.' };
      }
      const parsed = JSON.parse(rawText) as T;
      return { ok: true, data: parsed };
    } catch (err) {
      lastErr = err;
      const status = extractErrorStatus(err);
      if (attempt === 0 && (status === 429 || status >= 500)) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      break;
    }
  }

  const formatted = formatGeminiError(lastErr);
  return { ok: false, status: formatted.status, error: formatted.message };
}

export function safeNameOnly(name: string | null | undefined): string {
  if (!name) return 'Customer';
  return name.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Customer';
}

export function formatInrPlain(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return 'Not disclosed';
  return `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;
}
