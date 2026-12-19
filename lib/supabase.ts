import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createMockSupabase } from './mock-supabase';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  '';

let client: SupabaseClient | null = null;
let mockClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!url || !anonKey) {
    if (!mockClient) {
      mockClient = createMockSupabase();
    }
    return mockClient;
  }
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }) as unknown as SupabaseClient;
  }
  return client;
}

export function isDbConfigured() {
  return true;
}
