/*
# Vidhata Finance — Advanced Reports & Business Analytics Schema

Run this single idempotent SQL file in your Supabase SQL Editor AFTER
`20261221000000_employee_management_complete.sql`.

Reuses all existing tables (`leads`, `loan_applications`, `team_members`,
`commission_records`, `call_logs`, `customer_documents`, `lead_sources`,
`daily_sales_targets`, `audit_logs`) with zero duplicate data.

Adds:
1. Additive tracking columns on `leads`, `team_members`, `loan_applications`,
   and `commission_records` (for timestamps, branches, Sub-DSAs, and full
   commission reconciliation statuses).
2. `branches` — company branches & locations.
3. `rejection_reasons` — admin-editable bank rejection reason catalog.
4. `marketing_expenses` — monthly marketing / CAC expenses by lead source.
5. `sub_dsas` & `sub_dsa_transactions` — Sub-DSA directory & profitability ledger.
6. `report_permissions` — per-user report authorization managed by Main Admin.
7. Performance indexes & strict role-based RLS using `vf_current_role()`.
*/

-- ============ 1. New Tables ============
CREATE TABLE IF NOT EXISTS public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE,
  city text NOT NULL,
  state text,
  address text,
  manager_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rejection_reasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE,
  category text NOT NULL DEFAULT 'General',
  description text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.rejection_reasons (label, category, sort_order) VALUES
  ('Low CIBIL Score', 'Credit', 10),
  ('Insufficient Income', 'Income', 20),
  ('High FOIR', 'Obligations', 30),
  ('Employment Issues', 'Profile', 40),
  ('Business Vintage', 'Business', 50),
  ('Property Issues', 'Collateral', 60),
  ('Documentation Problems', 'Documents', 70),
  ('Bank Policy Mismatch', 'Policy', 80),
  ('Other Reasons', 'General', 90)
ON CONFLICT (label) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.marketing_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_month date NOT NULL,
  lead_source text NOT NULL,
  expense_type text NOT NULL CHECK (expense_type IN ('Advertising', 'Marketing', 'Telecalling', 'Referral', 'Other')),
  amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sub_dsas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE,
  contact_person text,
  mobile text,
  email text,
  city text,
  assigned_manager_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  lead_source text DEFAULT 'Partner Reference',
  default_payout_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (default_payout_pct >= 0 AND default_payout_pct <= 20),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sub_dsa_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_dsa_id uuid NOT NULL REFERENCES public.sub_dsas(id) ON DELETE CASCADE,
  loan_application_id uuid REFERENCES public.loan_applications(id) ON DELETE SET NULL,
  transaction_date date NOT NULL DEFAULT CURRENT_DATE,
  applications_count integer NOT NULL DEFAULT 0 CHECK (applications_count >= 0),
  sanctions_count integer NOT NULL DEFAULT 0 CHECK (sanctions_count >= 0),
  disbursements_count integer NOT NULL DEFAULT 0 CHECK (disbursements_count >= 0),
  disbursement_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (disbursement_amount >= 0),
  bank_commission_received numeric(14,2) NOT NULL DEFAULT 0 CHECK (bank_commission_received >= 0),
  sub_dsa_commission_payable numeric(14,2) NOT NULL DEFAULT 0 CHECK (sub_dsa_commission_payable >= 0),
  other_expenses numeric(14,2) NOT NULL DEFAULT 0 CHECK (other_expenses >= 0),
  payout_status text NOT NULL DEFAULT 'Pending' CHECK (payout_status IN ('Pending', 'Approved', 'Paid')),
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.report_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.app_users(id) ON DELETE CASCADE,
  can_view_overview boolean NOT NULL DEFAULT true,
  can_view_lead_sources boolean NOT NULL DEFAULT false,
  can_view_products boolean NOT NULL DEFAULT true,
  can_view_banks boolean NOT NULL DEFAULT true,
  can_view_employees boolean NOT NULL DEFAULT false,
  can_view_monthly boolean NOT NULL DEFAULT false,
  can_view_pending boolean NOT NULL DEFAULT true,
  can_view_rejections boolean NOT NULL DEFAULT true,
  can_view_commissions boolean NOT NULL DEFAULT false,
  can_view_cac boolean NOT NULL DEFAULT false,
  can_view_funnel boolean NOT NULL DEFAULT true,
  can_view_branches boolean NOT NULL DEFAULT false,
  can_view_sub_dsas boolean NOT NULL DEFAULT false,
  can_export boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ 2. Additive Columns on Existing Tables ============
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS sub_dsa_id uuid REFERENCES public.sub_dsas(id) ON DELETE SET NULL;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS contacted_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS qualified_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS documents_collected_at timestamptz;

ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS sub_dsa_id uuid REFERENCES public.sub_dsas(id) ON DELETE SET NULL;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS rejection_reason_id uuid REFERENCES public.rejection_reasons(id) ON DELETE SET NULL;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS sanctioned_at timestamptz;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS disbursed_at timestamptz;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS rejected_at timestamptz;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS next_action text;

ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS received_commission numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS bank_payout_amount numeric(14,2);
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS disputed_amount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS payment_date date;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS bank_received_date date;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS submitted_to_bank_at timestamptz;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS bank_reference text;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS reconciliation_notes text;

-- Allow full commission reconciliation statuses while keeping existing values valid
DO $$
DECLARE
  v_constraint text;
BEGIN
  FOR v_constraint IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'commission_records'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.commission_records DROP CONSTRAINT IF EXISTS %I', v_constraint);
  END LOOP;
END $$;

ALTER TABLE public.commission_records
  ADD CONSTRAINT commission_records_status_check
  CHECK (status IN ('Expected', 'Submitted to Bank', 'Approved', 'Received', 'Paid', 'Disputed', 'Cancelled'));

-- Keep exact timestamps automatically updated when application status changes
CREATE OR REPLACE FUNCTION public.vf_stamp_application_dates()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.application_status = 'Sanctioned' AND NEW.sanctioned_at IS NULL THEN
    NEW.sanctioned_at := now();
  END IF;
  IF NEW.application_status = 'Disbursed' THEN
    IF NEW.disbursed_at IS NULL THEN NEW.disbursed_at := now(); END IF;
    IF NEW.sanctioned_at IS NULL THEN NEW.sanctioned_at := now(); END IF;
    NEW.disbursement_status := 'Disbursed';
  END IF;
  IF NEW.application_status = 'Rejected' AND NEW.rejected_at IS NULL THEN
    NEW.rejected_at := now();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_vf_stamp_application_dates ON public.loan_applications;
CREATE TRIGGER trg_vf_stamp_application_dates
  BEFORE INSERT OR UPDATE ON public.loan_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.vf_stamp_application_dates();

-- Ensure standard lead sources exist (non-destructive)
INSERT INTO public.lead_sources (name) VALUES
  ('Facebook Ads'), ('Instagram Ads'), ('Google Ads'), ('WhatsApp'),
  ('Website'), ('Referral'), ('Telecalling'), ('Field Sales'),
  ('Existing Customer'), ('Partner Reference'), ('Other')
ON CONFLICT (name) DO NOTHING;

-- ============ 3. Performance Indexes ============
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_source_cat ON public.leads (lead_source, loan_category);
CREATE INDEX IF NOT EXISTS idx_leads_branch ON public.leads (branch_id);
CREATE INDEX IF NOT EXISTS idx_leads_sub_dsa ON public.leads (sub_dsa_id);
CREATE INDEX IF NOT EXISTS idx_apps_status_created ON public.loan_applications (application_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_bank_status ON public.loan_applications (bank_name, application_status);
CREATE INDEX IF NOT EXISTS idx_apps_disbursed_at ON public.loan_applications (disbursed_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_branch ON public.loan_applications (branch_id);
CREATE INDEX IF NOT EXISTS idx_apps_sub_dsa ON public.loan_applications (sub_dsa_id);
CREATE INDEX IF NOT EXISTS idx_apps_rejection_reason ON public.loan_applications (rejection_reason_id);
CREATE INDEX IF NOT EXISTS idx_comm_status_date ON public.commission_records (status, payment_date);
CREATE INDEX IF NOT EXISTS idx_comm_salesperson ON public.commission_records (salesperson_id);
CREATE INDEX IF NOT EXISTS idx_mkt_exp_month_src ON public.marketing_expenses (expense_month DESC, lead_source);
CREATE INDEX IF NOT EXISTS idx_sub_dsa_tx_date ON public.sub_dsa_transactions (sub_dsa_id, transaction_date DESC);

-- ============ 4. Strict Row-Level Security & Grants ============
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rejection_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_dsas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_dsa_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_permissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.branches FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches TO authenticated, service_role;

REVOKE ALL ON public.rejection_reasons FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rejection_reasons TO authenticated, service_role;

REVOKE ALL ON public.marketing_expenses FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_expenses TO authenticated, service_role;

REVOKE ALL ON public.sub_dsas FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sub_dsas TO authenticated, service_role;

REVOKE ALL ON public.sub_dsa_transactions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sub_dsa_transactions TO authenticated, service_role;

REVOKE ALL ON public.report_permissions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_permissions TO authenticated, service_role;

-- Branches: all authenticated staff can view; only Super Admin mutates
DROP POLICY IF EXISTS "vf_branches_select" ON public.branches;
DROP POLICY IF EXISTS "vf_branches_write" ON public.branches;
DROP POLICY IF EXISTS "vf_branches_update" ON public.branches;
DROP POLICY IF EXISTS "vf_branches_delete" ON public.branches;
CREATE POLICY "vf_branches_select" ON public.branches FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY "vf_branches_write" ON public.branches FOR INSERT TO authenticated WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_branches_update" ON public.branches FOR UPDATE TO authenticated USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_branches_delete" ON public.branches FOR DELETE TO authenticated USING (public.vf_current_role() = 'Super Admin');

-- Rejection reasons: all authenticated staff can view; only Super Admin mutates
DROP POLICY IF EXISTS "vf_rej_select" ON public.rejection_reasons;
DROP POLICY IF EXISTS "vf_rej_write" ON public.rejection_reasons;
DROP POLICY IF EXISTS "vf_rej_update" ON public.rejection_reasons;
DROP POLICY IF EXISTS "vf_rej_delete" ON public.rejection_reasons;
CREATE POLICY "vf_rej_select" ON public.rejection_reasons FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY "vf_rej_write" ON public.rejection_reasons FOR INSERT TO authenticated WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_rej_update" ON public.rejection_reasons FOR UPDATE TO authenticated USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_rej_delete" ON public.rejection_reasons FOR DELETE TO authenticated USING (public.vf_current_role() = 'Super Admin');

-- Marketing expenses (sensitive financial): Super Admin only
DROP POLICY IF EXISTS "vf_mkt_all" ON public.marketing_expenses;
CREATE POLICY "vf_mkt_all" ON public.marketing_expenses FOR ALL TO authenticated
  USING (public.vf_current_role() = 'Super Admin')
  WITH CHECK (public.vf_current_role() = 'Super Admin');

-- Sub-DSAs & transactions (sensitive financial): Super Admin only
DROP POLICY IF EXISTS "vf_subdsa_all" ON public.sub_dsas;
CREATE POLICY "vf_subdsa_all" ON public.sub_dsas FOR ALL TO authenticated
  USING (public.vf_current_role() = 'Super Admin')
  WITH CHECK (public.vf_current_role() = 'Super Admin');

DROP POLICY IF EXISTS "vf_subdsa_tx_all" ON public.sub_dsa_transactions;
CREATE POLICY "vf_subdsa_tx_all" ON public.sub_dsa_transactions FOR ALL TO authenticated
  USING (public.vf_current_role() = 'Super Admin')
  WITH CHECK (public.vf_current_role() = 'Super Admin');

-- Report permissions: Super Admin manages all; authenticated user can read own row
DROP POLICY IF EXISTS "vf_rpt_perm_select" ON public.report_permissions;
DROP POLICY IF EXISTS "vf_rpt_perm_admin" ON public.report_permissions;
CREATE POLICY "vf_rpt_perm_select" ON public.report_permissions FOR SELECT TO authenticated
  USING (
    public.vf_current_role() = 'Super Admin'
    OR user_id = (SELECT u.id FROM public.app_users u WHERE u.auth_user_id = auth.uid() LIMIT 1)
  );
CREATE POLICY "vf_rpt_perm_admin" ON public.report_permissions FOR ALL TO authenticated
  USING (public.vf_current_role() = 'Super Admin')
  WITH CHECK (public.vf_current_role() = 'Super Admin');
