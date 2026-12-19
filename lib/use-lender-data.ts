'use client';

import { useEffect, useState } from 'react';
import { getSupabase, isDbConfigured } from './supabase';
import type { Lender, LoanProduct } from './types';

export function useLenderData() {
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [products, setProducts] = useState<LoanProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabase();
    if (!supabase) {
      setError('Database connection is not configured.');
      setLoading(false);
      return;
    }
    (async () => {
      const [lRes, pRes] = await Promise.all([
        supabase.from('lenders').select('*').order('legal_name'),
        supabase.from('loan_products').select('*').order('product_name'),
      ]);
      if (cancelled) return;
      if (lRes.error || pRes.error) {
        setError(lRes.error?.message || pRes.error?.message || 'Failed to load lender data');
        setLoading(false);
        return;
      }
      setLenders((lRes.data || []) as Lender[]);
      setProducts((pRes.data || []) as LoanProduct[]);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { lenders, products, loading, error };
}
