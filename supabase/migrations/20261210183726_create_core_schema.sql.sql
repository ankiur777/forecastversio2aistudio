/*
# Create Vidhata Finance schema (lenders, products, forecasts, policy log, settings)

1. Purpose
   Phase 1 backend for the loan forecasting app: store the Indian lender
   database with per-product eligibility policies, saved forecast runs, and
   an audit trail of every policy change.

2. New Tables
   - `lenders`: one row per financial institution (legal name, brand,
     category, RBI status, website, active flag).
   - `loan_products`: one row per lender x product combination carrying the
     full published policy (amount range, rates, tenure, fees, income,
     credit score, age, employment, FOIR, LTV, official application URL,
     verification metadata).
   - `forecasts`: every analysis run (customer snapshot + full result JSON
     + counts used by dashboard KPIs).
   - `policy_updates`: append-only audit log of manual edits (old/new value,
     who changed it, when).
   - `app_settings`: single-row key/value store (e.g. configured weights).

3. Security
   - RLS enabled on all five tables.
   - This is a single-tenant internal DSA tool with no sign-in screen, so
     policies target `anon, authenticated` and intentionally allow full
     CRUD within the published scope.
   - Explicit GRANTs for anon, authenticated and service_role.

4. Notes
   - All writes to policy data go through the app's Policy Updates screen,
     which records every change in `policy_updates`.
   - No destructive operations; idempotent CREATE IF NOT EXISTS used.
*/

CREATE TABLE IF NOT EXISTS lenders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL UNIQUE,
  brand_name text,
  category text NOT NULL CHECK (category IN (
    'Public Sector Bank', 'Private Bank', 'Small Finance Bank', 'NBFC',
    'Housing Finance Company'
  )),
  rbi_status text,
  website text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loan_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_id uuid NOT NULL REFERENCES lenders(id) ON DELETE CASCADE,
  product_name text NOT NULL,
  min_amount numeric,
  max_amount numeric,
  interest_min numeric,
  interest_max numeric,
  tenure_min_months integer,
  tenure_max_months integer,
  processing_fee_pct numeric,
  min_income_monthly numeric,
  min_credit_score integer,
  min_age integer,
  max_age integer,
  employment_types text[],
  min_work_experience_months integer,
  min_business_vintage_months integer,
  max_foir_pct numeric,
  secured boolean,
  max_ltv_pct numeric,
  official_application_url text,
  url_last_verified date,
  last_verified_at date,
  verification_status text DEFAULT 'Needs Verification',
  data_source text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lender_id, product_name)
);

CREATE TABLE IF NOT EXISTS forecasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name text NOT NULL,
  customer_age integer,
  mobile text,
  loan_type text NOT NULL,
  state text,
  city text,
  required_amount numeric NOT NULL,
  monthly_income numeric,
  cibil_score integer,
  result jsonb NOT NULL,
  strong_matches integer NOT NULL DEFAULT 0,
  potential_matches integer NOT NULL DEFAULT 0,
  manual_review_count integer NOT NULL DEFAULT 0,
  rejected_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS policy_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES loan_products(id) ON DELETE SET NULL,
  lender_name text NOT NULL,
  product_name text NOT NULL,
  field_name text NOT NULL,
  old_value text,
  new_value text,
  changed_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON lenders TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON loan_products TO anon, authenticated;
GRANT SELECT, INSERT ON forecasts TO anon, authenticated;
GRANT SELECT ON policy_updates TO anon, authenticated;
GRANT SELECT, UPDATE, INSERT ON app_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON lenders TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON loan_products TO service_role;
GRANT SELECT, INSERT ON forecasts TO service_role;
GRANT SELECT, INSERT ON policy_updates TO service_role;
GRANT SELECT, UPDATE, INSERT ON app_settings TO service_role;

DROP POLICY IF EXISTS "lenders_read" ON lenders;
CREATE POLICY "lenders_read" ON lenders FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "lenders_write" ON lenders;
CREATE POLICY "lenders_write" ON lenders FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "lenders_update" ON lenders;
CREATE POLICY "lenders_update" ON lenders FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "lenders_delete" ON lenders;
CREATE POLICY "lenders_delete" ON lenders FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "products_read" ON loan_products;
CREATE POLICY "products_read" ON loan_products FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "products_write" ON loan_products;
CREATE POLICY "products_write" ON loan_products FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "products_update" ON loan_products;
CREATE POLICY "products_update" ON loan_products FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "products_delete" ON loan_products;
CREATE POLICY "products_delete" ON loan_products FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "forecasts_read" ON forecasts;
CREATE POLICY "forecasts_read" ON forecasts FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "forecasts_insert" ON forecasts;
CREATE POLICY "forecasts_insert" ON forecasts FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "policy_updates_read" ON policy_updates;
CREATE POLICY "policy_updates_read" ON policy_updates FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "policy_updates_insert" ON policy_updates;
CREATE POLICY "policy_updates_insert" ON policy_updates FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "settings_read" ON app_settings;
CREATE POLICY "settings_read" ON app_settings FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "settings_write" ON app_settings;
CREATE POLICY "settings_write" ON app_settings FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "settings_update" ON app_settings;
CREATE POLICY "settings_update" ON app_settings FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_loan_products_lender ON loan_products(lender_id);
CREATE INDEX IF NOT EXISTS idx_loan_products_name ON loan_products(product_name);
CREATE INDEX IF NOT EXISTS idx_forecasts_created ON forecasts(created_at DESC);