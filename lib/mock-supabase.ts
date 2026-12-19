import type { SupabaseClient } from '@supabase/supabase-js';
import { buildInitialMockDb, type MockTables } from './mock-seed';

const STORAGE_KEY = 'vidhata_mock_db_v1';

let memoryDb: MockTables | null = null;
const memoryFiles = new Map<string, string>();

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
}

function loadDb(): MockTables {
  if (typeof window === 'undefined') {
    if (!memoryDb) memoryDb = buildInitialMockDb();
    return memoryDb;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockTables;
      if (parsed && Array.isArray(parsed.lenders) && parsed.lenders.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors and fall back to fresh seed
  }
  const initial = buildInitialMockDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: MockTables) {
  memoryDb = db;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors
    }
  }
}

type FilterFn = (row: Record<string, unknown>) => boolean;

function parseOrClause(clause: string): FilterFn {
  const parts = clause.split(',').map(p => p.trim()).filter(Boolean);
  return row =>
    parts.some(part => {
      const firstDot = part.indexOf('.');
      const secondDot = part.indexOf('.', firstDot + 1);
      if (firstDot === -1 || secondDot === -1) return false;
      const col = part.slice(0, firstDot);
      const op = part.slice(firstDot + 1, secondDot);
      const val = part.slice(secondDot + 1);
      if (op === 'eq') return String(row[col] ?? '') === val;
      if (op === 'neq') return String(row[col] ?? '') !== val;
      return false;
    });
}

class MockQueryBuilder {
  private table: string;
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private upsertOpts: { onConflict?: string } = {};
  private filters: FilterFn[] = [];
  private orderBy: { col: string; ascending: boolean } | null = null;
  private maxRows: number | null = null;
  private singleMode: 'none' | 'single' | 'maybe' = 'none';
  private returnData = false;

  constructor(table: string) {
    this.table = table;
  }

  select(_columns?: string) {
    if (this.op === 'select') {
      this.returnData = true;
    } else {
      this.returnData = true;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.op = 'insert';
    this.payload = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.op = 'update';
    this.payload = values;
    return this;
  }

  upsert(values: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.payload = values;
    this.upsertOpts = opts || {};
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push(row => row[col] === val);
    return this;
  }

  neq(col: string, val: unknown) {
    this.filters.push(row => row[col] !== val);
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push(row => {
      const rv = row[col];
      if (rv == null) return false;
      return String(rv) >= String(val);
    });
    return this;
  }

  in(col: string, vals: unknown[]) {
    const set = new Set(vals);
    this.filters.push(row => set.has(row[col]));
    return this;
  }

  or(clause: string) {
    this.filters.push(parseOrClause(clause));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending !== false };
    return this;
  }

  limit(n: number) {
    this.maxRows = n;
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this;
  }

  maybeSingle() {
    this.singleMode = 'maybe';
    return this;
  }

  private execute(): { data: unknown; error: null | { message: string } } {
    const db = loadDb();
    if (!db[this.table]) db[this.table] = [];
    const rows = db[this.table];

    if (this.op === 'select') {
      let out = rows.filter(r => this.filters.every(f => f(r)));
      if (this.orderBy) {
        const { col, ascending } = this.orderBy;
        out = [...out].sort((a, b) => {
          const av = a[col];
          const bv = b[col];
          if (av == null && bv == null) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
          return ascending ? cmp : -cmp;
        });
      }
      if (this.maxRows != null) out = out.slice(0, this.maxRows);
      if (this.singleMode === 'maybe') return { data: out[0] ?? null, error: null };
      if (this.singleMode === 'single') return { data: out[0] ?? null, error: out[0] ? null : { message: 'Row not found' } };
      return { data: out, error: null };
    }

    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
      const nowIso = new Date().toISOString();
      const inserted = items.map(item => ({
        id: makeId(),
        created_at: nowIso,
        updated_at: nowIso,
        ...item,
      }));
      db[this.table] = [...inserted, ...rows];
      saveDb(db);
      if (this.singleMode === 'maybe' || this.singleMode === 'single') {
        return { data: inserted[0] ?? null, error: null };
      }
      return { data: this.returnData ? inserted : inserted, error: null };
    }

    if (this.op === 'update') {
      const patch = (this.payload || {}) as Record<string, unknown>;
      const updated: Record<string, unknown>[] = [];
      db[this.table] = rows.map(r => {
        if (this.filters.every(f => f(r))) {
          const next = { ...r, ...patch };
          updated.push(next);
          return next;
        }
        return r;
      });
      saveDb(db);
      if (this.singleMode === 'maybe' || this.singleMode === 'single') {
        return { data: updated[0] ?? null, error: null };
      }
      return { data: updated, error: null };
    }

    if (this.op === 'upsert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
      const conflictKeys = (this.upsertOpts.onConflict || 'id').split(',').map(s => s.trim());
      const nowIso = new Date().toISOString();
      const result: Record<string, unknown>[] = [];
      for (const item of items) {
        const idx = rows.findIndex(r => conflictKeys.every(k => r[k] !== undefined && r[k] === item[k]));
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...item, updated_at: nowIso };
          result.push(rows[idx]);
        } else {
          const row = { id: makeId(), created_at: nowIso, updated_at: nowIso, ...item };
          rows.unshift(row);
          result.push(row);
        }
      }
      db[this.table] = rows;
      saveDb(db);
      if (this.singleMode === 'maybe' || this.singleMode === 'single') {
        return { data: result[0] ?? null, error: null };
      }
      return { data: result, error: null };
    }

    if (this.op === 'delete') {
      const remaining = rows.filter(r => !this.filters.every(f => f(r)));
      db[this.table] = remaining;
      saveDb(db);
      return { data: [], error: null };
    }

    return { data: [], error: null };
  }

  then<TResult1 = { data: unknown; error: null | { message: string } }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

export function createMockSupabase(): SupabaseClient {
  const mock = {
    from(table: string) {
      return new MockQueryBuilder(table);
    },
    storage: {
      from(_bucket: string) {
        return {
          async upload(path: string, file: File) {
            try {
              const reader = new FileReader();
              const dataUrl = await new Promise<string>(resolve => {
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => resolve('');
                reader.readAsDataURL(file);
              });
              if (dataUrl) memoryFiles.set(path, dataUrl);
            } catch {
              // ignore FileReader issues in non-browser contexts
            }
            return { data: { path }, error: null };
          },
          async createSignedUrl(path: string, _expiresIn: number) {
            const stored = memoryFiles.get(path);
            if (stored) return { data: { signedUrl: stored }, error: null };
            const blob = new Blob([`Mock document preview for ${path}`], { type: 'text/plain' });
            const url = typeof URL !== 'undefined' ? URL.createObjectURL(blob) : '';
            return { data: { signedUrl: url }, error: null };
          },
        };
      },
    },
  };
  return mock as unknown as SupabaseClient;
}
