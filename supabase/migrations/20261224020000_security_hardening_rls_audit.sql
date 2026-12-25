/*
# VITTVEDA / Vidhata Finance — Security Hardening, RLS Lockdown & Immutable Audit Log

SAFE & NON-DESTRUCTIVE:
- Zero DROP TABLE, TRUNCATE, or DELETE data statements.
- Fully idempotent (uses IF EXISTS / IF NOT EXISTS / to_regclass guards).
- Preserves all existing CRM, AI, loan forecasting, WhatsApp, lead capture,
  call logs, commission, employee management, reports, and Cashfree payment flows.
- Separates Phase 1 (safe to run immediately) from Phase 2 (commented opt-in
  strict lockdown after legacy browser-anon CRM reads move to server routes).
*/

-- =====================================================================
-- 1. IMMUTABLE SECURITY AUDIT LOG TABLE
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  result text NOT NULL DEFAULT 'success' CHECK (result IN ('success', 'failure', 'blocked')),
  ip_address text,
  ip_hash text,
  user_agent text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sec_audit_created_at
  ON public.security_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_action
  ON public.security_audit_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_result
  ON public.security_audit_logs (result, created_at DESC);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Strict grants: NO UPDATE, NO DELETE for anon or authenticated (immutable log)
REVOKE ALL ON public.security_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.security_audit_logs TO authenticated;
GRANT INSERT ON public.security_audit_logs TO anon;
GRANT SELECT, INSERT ON public.security_audit_logs TO service_role;

DROP POLICY IF EXISTS "sec_audit_admin_select" ON public.security_audit_logs;
CREATE POLICY "sec_audit_admin_select" ON public.security_audit_logs
  FOR SELECT TO authenticated
  USING (public.vf_current_role() = 'Super Admin');

-- Allow appending security events (e.g., failed login, exports, role changes),
-- while blocking any edit/delete via absence of UPDATE/DELETE policies and grants.
DROP POLICY IF EXISTS "sec_audit_auth_insert" ON public.security_audit_logs;
CREATE POLICY "sec_audit_auth_insert" ON public.security_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "sec_audit_anon_insert_auth_events" ON public.security_audit_logs;
CREATE POLICY "sec_audit_anon_insert_auth_events" ON public.security_audit_logs
  FOR INSERT TO anon
  WITH CHECK (action IN ('auth.login', 'auth.register_agency', 'auth.setup_main_admin', 'auth.accept_invite', 'auth.password_reset_request'));

-- Belt-and-suspenders immutability trigger (blocks accidental UPDATE/DELETE even by privileged clients except migrations)
CREATE OR REPLACE FUNCTION public.vf_prevent_security_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'security_audit_logs is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_security_audit_immutable ON public.security_audit_logs;
CREATE TRIGGER trg_security_audit_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.vf_prevent_security_log_mutation();

-- =====================================================================
-- 2. PREVENT SELF ROLE ESCALATION & PRIVILEGED FIELD TAMPERING
-- =====================================================================
CREATE OR REPLACE FUNCTION public.vf_guard_app_user_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, auth
AS $$
BEGIN
  -- Allow server service_role and internal SECURITY DEFINER admin RPCs where auth.uid() IS NULL
  IF current_user IN ('postgres', 'service_role') OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- If a non-Super-Admin authenticated user attempts to alter role, status, or linked member
  IF public.vf_current_role() IS DISTINCT FROM 'Super Admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.team_member_id IS DISTINCT FROM OLD.team_member_id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
      RAISE EXCEPTION 'Unauthorized role or account status modification.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.app_users') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_guard_app_user_role ON public.app_users;
    CREATE TRIGGER trg_guard_app_user_role
      BEFORE UPDATE ON public.app_users
      FOR EACH ROW
      EXECUTE FUNCTION public.vf_guard_app_user_role();
  END IF;
END $$;

-- =====================================================================
-- 3. ENABLE ROW LEVEL SECURITY ON EVERY APPLICATION TABLE
-- =====================================================================
DO $$
DECLARE
  tbl text;
  all_tables text[] := ARRAY[
    'lenders', 'loan_products', 'forecasts', 'policy_updates', 'app_settings',
    'leads', 'lead_sources', 'team_members', 'call_logs', 'meeting_logs',
    'customer_notes', 'customer_documents', 'follow_up_reminders',
    'lead_status_history', 'loan_applications', 'crm_activity_logs',
    'calculator_history', 'app_users', 'account_invitations', 'teams',
    'team_memberships', 'daily_sales_targets', 'commission_records',
    'employee_login_logs', 'notifications', 'audit_logs', 'attendance_records',
    'tasks', 'branches', 'marketing_expenses', 'rejection_reasons',
    'report_permissions', 'sub_dsas', 'sub_dsa_transactions', 'agencies',
    'coupons', 'platform_announcements', 'platform_config', 'public_enquiries',
    'subscription_plans', 'payment_transactions', 'payment_audit_logs',
    'payment_webhook_events', 'whatsapp_settings', 'whatsapp_templates',
    'whatsapp_automation_rules', 'whatsapp_messages', 'commission_agreements',
    'employee_commission_rules', 'commission_reconciliations',
    'lead_integrations', 'lead_form_mappings', 'lead_capture_events',
    'lead_assignment_rules', 'lead_assignment_history', 'lead_enquiries',
    'lead_notifications', 'security_audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;

-- =====================================================================
-- 4. PHASE 1: REVOKE ANON ACCESS & REMOVE PERMISSIVE USING(true) POLICIES
--    ON SERVER-AUTHENTICATED / SENSITIVE TABLES (SAFE & NON-BREAKING)
-- =====================================================================
DO $$
BEGIN
  -- 4a. Strictly internal/auth/integration secrets tables (service_role only)
  IF to_regclass('public.app_users') IS NOT NULL THEN
    REVOKE ALL ON public.app_users FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_users TO service_role;
  END IF;
  IF to_regclass('public.account_invitations') IS NOT NULL THEN
    REVOKE ALL ON public.account_invitations FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_invitations TO service_role;
  END IF;
  IF to_regclass('public.whatsapp_settings') IS NOT NULL THEN
    REVOKE ALL ON public.whatsapp_settings FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_settings TO service_role;
  END IF;
  IF to_regclass('public.lead_integrations') IS NOT NULL THEN
    REVOKE ALL ON public.lead_integrations FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_integrations TO service_role;
  END IF;
  IF to_regclass('public.payment_webhook_events') IS NOT NULL THEN
    REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon;
    GRANT SELECT ON public.payment_webhook_events TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_webhook_events TO service_role;
  END IF;

  -- 4b. Audit & login logs — never readable/modifiable/deletable by anon or ordinary staff
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE ALL ON public.audit_logs FROM PUBLIC, anon;
    GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
    GRANT SELECT, INSERT ON public.audit_logs TO service_role;
    DROP POLICY IF EXISTS "staff_read_audit" ON public.audit_logs;
    DROP POLICY IF EXISTS "staff_write_audit" ON public.audit_logs;
    DROP POLICY IF EXISTS "staff_update_audit" ON public.audit_logs;
    DROP POLICY IF EXISTS "staff_delete_audit" ON public.audit_logs;
    DROP POLICY IF EXISTS "vf_audit_select" ON public.audit_logs;
    DROP POLICY IF EXISTS "vf_audit_insert" ON public.audit_logs;
    CREATE POLICY "vf_audit_select" ON public.audit_logs
      FOR SELECT TO authenticated USING (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_audit_insert" ON public.audit_logs
      FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
  END IF;

  IF to_regclass('public.employee_login_logs') IS NOT NULL THEN
    REVOKE ALL ON public.employee_login_logs FROM PUBLIC, anon;
    GRANT SELECT, INSERT ON public.employee_login_logs TO authenticated;
    GRANT SELECT, INSERT ON public.employee_login_logs TO service_role;
    DROP POLICY IF EXISTS "staff_read_login_logs" ON public.employee_login_logs;
    DROP POLICY IF EXISTS "staff_write_login_logs" ON public.employee_login_logs;
    DROP POLICY IF EXISTS "vf_login_logs_select" ON public.employee_login_logs;
    DROP POLICY IF EXISTS "vf_login_logs_insert" ON public.employee_login_logs;
    CREATE POLICY "vf_login_logs_select" ON public.employee_login_logs
      FOR SELECT TO authenticated USING (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_login_logs_insert" ON public.employee_login_logs
      FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
  END IF;

  -- 4c. Teams, Memberships, Targets, Notifications — revoke anon, scope authenticated
  IF to_regclass('public.teams') IS NOT NULL THEN
    REVOKE ALL ON public.teams FROM PUBLIC, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.teams TO authenticated, service_role;
    DROP POLICY IF EXISTS "staff_read_teams" ON public.teams;
    DROP POLICY IF EXISTS "staff_write_teams" ON public.teams;
    DROP POLICY IF EXISTS "staff_update_teams" ON public.teams;
    DROP POLICY IF EXISTS "staff_delete_teams" ON public.teams;
    DROP POLICY IF EXISTS "vf_teams_read" ON public.teams;
    CREATE POLICY "vf_teams_read" ON public.teams FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
  END IF;

  IF to_regclass('public.team_memberships') IS NOT NULL THEN
    REVOKE ALL ON public.team_memberships FROM PUBLIC, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_memberships TO authenticated, service_role;
    DROP POLICY IF EXISTS "staff_read_memberships" ON public.team_memberships;
    DROP POLICY IF EXISTS "staff_write_memberships" ON public.team_memberships;
    DROP POLICY IF EXISTS "staff_update_memberships" ON public.team_memberships;
    DROP POLICY IF EXISTS "staff_delete_memberships" ON public.team_memberships;
    DROP POLICY IF EXISTS "vf_memberships_read" ON public.team_memberships;
    CREATE POLICY "vf_memberships_read" ON public.team_memberships FOR SELECT TO authenticated
      USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());
  END IF;

  IF to_regclass('public.daily_sales_targets') IS NOT NULL THEN
    REVOKE ALL ON public.daily_sales_targets FROM PUBLIC, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_sales_targets TO authenticated, service_role;
    DROP POLICY IF EXISTS "staff_read_targets" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "staff_write_targets" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "staff_update_targets" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "staff_delete_targets" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "vf_targets_read" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "vf_targets_write" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "vf_targets_update" ON public.daily_sales_targets;
    DROP POLICY IF EXISTS "vf_targets_delete" ON public.daily_sales_targets;
    CREATE POLICY "vf_targets_read" ON public.daily_sales_targets FOR SELECT TO authenticated
      USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());
    CREATE POLICY "vf_targets_write" ON public.daily_sales_targets FOR INSERT TO authenticated
      WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_targets_update" ON public.daily_sales_targets FOR UPDATE TO authenticated
      USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_targets_delete" ON public.daily_sales_targets FOR DELETE TO authenticated
      USING (public.vf_current_role() = 'Super Admin');
  END IF;

  IF to_regclass('public.notifications') IS NOT NULL THEN
    REVOKE ALL ON public.notifications FROM PUBLIC, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated, service_role;
    DROP POLICY IF EXISTS "staff_read_notifications" ON public.notifications;
    DROP POLICY IF EXISTS "staff_write_notifications" ON public.notifications;
    DROP POLICY IF EXISTS "staff_update_notifications" ON public.notifications;
    DROP POLICY IF EXISTS "staff_delete_notifications" ON public.notifications;
    DROP POLICY IF EXISTS "vf_notif_select" ON public.notifications;
    DROP POLICY IF EXISTS "vf_notif_insert" ON public.notifications;
    DROP POLICY IF EXISTS "vf_notif_update" ON public.notifications;
    CREATE POLICY "vf_notif_select" ON public.notifications FOR SELECT TO authenticated
      USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());
    CREATE POLICY "vf_notif_insert" ON public.notifications FOR INSERT TO authenticated
      WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_notif_update" ON public.notifications FOR UPDATE TO authenticated
      USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id())
      WITH CHECK (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());
  END IF;

  -- 4d. Public catalog tables: read-only for anon; writes strictly Super Admin / service_role
  IF to_regclass('public.lenders') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON public.lenders FROM anon;
    DROP POLICY IF EXISTS "lenders_write" ON public.lenders;
    DROP POLICY IF EXISTS "lenders_update" ON public.lenders;
    DROP POLICY IF EXISTS "lenders_delete" ON public.lenders;
    DROP POLICY IF EXISTS "vf_lenders_admin_write" ON public.lenders;
    DROP POLICY IF EXISTS "vf_lenders_admin_update" ON public.lenders;
    DROP POLICY IF EXISTS "vf_lenders_admin_delete" ON public.lenders;
    CREATE POLICY "vf_lenders_admin_write" ON public.lenders FOR INSERT TO authenticated
      WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_lenders_admin_update" ON public.lenders FOR UPDATE TO authenticated
      USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_lenders_admin_delete" ON public.lenders FOR DELETE TO authenticated
      USING (public.vf_current_role() = 'Super Admin');
  END IF;

  IF to_regclass('public.loan_products') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON public.loan_products FROM anon;
    DROP POLICY IF EXISTS "products_write" ON public.loan_products;
    DROP POLICY IF EXISTS "products_update" ON public.loan_products;
    DROP POLICY IF EXISTS "products_delete" ON public.loan_products;
    DROP POLICY IF EXISTS "vf_products_admin_write" ON public.loan_products;
    DROP POLICY IF EXISTS "vf_products_admin_update" ON public.loan_products;
    DROP POLICY IF EXISTS "vf_products_admin_delete" ON public.loan_products;
    CREATE POLICY "vf_products_admin_write" ON public.loan_products FOR INSERT TO authenticated
      WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_products_admin_update" ON public.loan_products FOR UPDATE TO authenticated
      USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
    CREATE POLICY "vf_products_admin_delete" ON public.loan_products FOR DELETE TO authenticated
      USING (public.vf_current_role() = 'Super Admin');
  END IF;

  -- 4e. Prevent anonymous deletion of app_settings
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    REVOKE DELETE ON public.app_settings FROM anon;
  END IF;

  -- 4f. Public enquiries: allow anonymous INSERT only (never SELECT/UPDATE/DELETE)
  IF to_regclass('public.public_enquiries') IS NOT NULL THEN
    REVOKE SELECT, UPDATE, DELETE ON public.public_enquiries FROM anon;
    GRANT INSERT ON public.public_enquiries TO anon, authenticated;
  END IF;

  -- 4g. Commission records: block anon completely
  IF to_regclass('public.commission_records') IS NOT NULL THEN
    REVOKE ALL ON public.commission_records FROM PUBLIC, anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.commission_records TO authenticated, service_role;
  END IF;

  -- 4h. Lock down storage bucket `customer-documents` as PRIVATE and block anon DELETE/UPDATE
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets SET public = false WHERE id = 'customer-documents';
  END IF;
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Staff can update customer documents" ON storage.objects;
    DROP POLICY IF EXISTS "Staff can delete customer documents" ON storage.objects;
    CREATE POLICY "Staff can update customer documents"
      ON storage.objects FOR UPDATE TO authenticated
      USING (bucket_id = 'customer-documents')
      WITH CHECK (bucket_id = 'customer-documents');
    CREATE POLICY "Staff can delete customer documents"
      ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'customer-documents' AND (public.vf_current_role() = 'Super Admin' OR owner = auth.uid()));
  END IF;
END $$;

-- =====================================================================
-- 5. PHASE 2 (OPTIONAL — RUN AFTER MIGRATING LEGACY BROWSER CRM CALLS
--    TO AUTHENTICATED SERVER API ROUTES)
--
-- Currently, browser pages under app/crm/*, components/document-autofill.tsx,
-- and app/settings/page.tsx query the tables below using lib/supabase.ts
-- (which uses NEXT_PUBLIC_SUPABASE_ANON_KEY). Once those reads/writes are
-- moved behind authenticated /api/* routes using createUserSupabase(sb_at),
-- uncomment and run the block below for full zero-anon lockdown:
--
-- REVOKE ALL ON public.leads, public.call_logs, public.meeting_logs,
--   public.customer_notes, public.customer_documents, public.follow_up_reminders,
--   public.lead_status_history, public.loan_applications, public.crm_activity_logs,
--   public.calculator_history, public.forecasts, public.team_members,
--   public.app_settings, public.policy_updates FROM PUBLIC, anon;
-- DROP POLICY IF EXISTS "crm_anon_leads" ON public.leads;
-- DROP POLICY IF EXISTS "Staff can upload customer documents" ON storage.objects;
-- DROP POLICY IF EXISTS "Staff can read customer documents" ON storage.objects;
-- CREATE POLICY "auth_upload_customer_docs" ON storage.objects FOR INSERT TO authenticated
--   WITH CHECK (bucket_id = 'customer-documents');
-- CREATE POLICY "auth_read_customer_docs" ON storage.objects FOR SELECT TO authenticated
--   USING (bucket_id = 'customer-documents');
-- =====================================================================

NOTIFY pgrst, 'reload schema';
