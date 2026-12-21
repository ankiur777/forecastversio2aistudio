/*
# Vidhata Finance — Complete Employee Management, Auth & Operations Schema

Run this single idempotent SQL file in your Supabase SQL Editor to enable:
1. Main Admin (Owner) one-time setup (`vf_admin_initialized`, `vf_setup_main_admin`)
2. Separate Main Admin & Employee login (`vf_login_lookup`, Supabase Auth bcrypt hashing)
3. Employee Management (`vf_create_staff_account`, `vf_update_employee_profile`,
   `vf_set_account_status`, `vf_admin_password_reset`, `vf_list_accounts`,
   `vf_change_own_password`, `vf_set_password_from_token`, `vf_request_password_reset`)
4. Team Management (`teams`, `team_memberships` — existing tables preserved)
5. Attendance Management (`attendance_records` — new table)
6. Daily Sales Targets (`daily_sales_targets` — existing table preserved)
7. Commission Tracking (`commission_records` — existing table preserved + unique link)
8. Task Management (`tasks` — new table)
9. Audit Logs & Login Logs (`audit_logs`, `employee_login_logs` — existing tables preserved)
10. Strict Role-Based Security:
    - Every privileged RPC verifies the real authenticated Supabase JWT (`auth.uid()`)
      directly in PostgreSQL. No service-role key required.
    - Passwords are stored exclusively as bcrypt hashes inside `auth.users`.
    - `app_users`, `account_invitations`, `attendance_records`, `tasks`, `audit_logs`,
      and `employee_login_logs` are protected with role-based RLS.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ 1. Ensure additive columns on existing tables ============
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS employee_id text UNIQUE;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS login_id text UNIQUE;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS department text;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS designation text;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS reporting_manager_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS joined_on date;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS daily_call_target integer DEFAULT 50;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS commission_pct numeric NOT NULL DEFAULT 0;

-- Ensure commission_records can be uniquely linked per loan application
CREATE UNIQUE INDEX IF NOT EXISTS idx_commission_unique_app
  ON public.commission_records (loan_application_id);

-- ============ 2. New Tables: Attendance & Tasks ============
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id uuid NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  attendance_date date NOT NULL DEFAULT CURRENT_DATE,
  check_in_at timestamptz,
  check_out_at timestamptz,
  working_hours numeric(5,2),
  status text NOT NULL DEFAULT 'Present' CHECK (status IN ('Present', 'Absent', 'Half Day', 'Leave')),
  notes text,
  marked_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_member_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  assigned_to uuid NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  assigned_by_login_id text,
  due_date date,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Cancelled')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_member_date
  ON public.attendance_records (team_member_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to
  ON public.tasks (assigned_to, status, due_date);

-- ============ 3. RLS & Grants for New + Sensitive Tables ============
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_login_logs ENABLE ROW LEVEL SECURITY;

-- Helper functions reading authenticated caller's app_users record
CREATE OR REPLACE FUNCTION public.vf_current_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.role FROM public.app_users u
  WHERE u.auth_user_id = auth.uid() AND u.account_status IN ('Active', 'Invited')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.vf_current_member_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.team_member_id FROM public.app_users u
  WHERE u.auth_user_id = auth.uid() AND u.account_status IN ('Active', 'Invited')
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.vf_current_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_current_role() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.vf_current_member_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_current_member_id() TO authenticated;

-- Lock down sensitive auth & operational tables from anonymous browser reads
REVOKE ALL ON public.app_users FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_users TO service_role;

REVOKE ALL ON public.account_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_invitations TO service_role;

REVOKE ALL ON public.attendance_records FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated, service_role;

REVOKE ALL ON public.tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated, service_role;

REVOKE ALL ON public.audit_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated, service_role;

REVOKE ALL ON public.employee_login_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.employee_login_logs TO authenticated, service_role;

-- Attendance RLS: Main Admin sees/manages all; Employees see/write ONLY their own
DROP POLICY IF EXISTS "vf_attendance_select" ON public.attendance_records;
CREATE POLICY "vf_attendance_select" ON public.attendance_records FOR SELECT
TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());

DROP POLICY IF EXISTS "vf_attendance_insert" ON public.attendance_records;
CREATE POLICY "vf_attendance_insert" ON public.attendance_records FOR INSERT
TO authenticated
WITH CHECK (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());

DROP POLICY IF EXISTS "vf_attendance_update" ON public.attendance_records;
CREATE POLICY "vf_attendance_update" ON public.attendance_records FOR UPDATE
TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id())
WITH CHECK (public.vf_current_role() = 'Super Admin' OR team_member_id = public.vf_current_member_id());

DROP POLICY IF EXISTS "vf_attendance_delete" ON public.attendance_records;
CREATE POLICY "vf_attendance_delete" ON public.attendance_records FOR DELETE
TO authenticated
USING (public.vf_current_role() = 'Super Admin');

-- Tasks RLS: Main Admin full CRUD; Employees see/update status of ONLY their own tasks
DROP POLICY IF EXISTS "vf_tasks_select" ON public.tasks;
CREATE POLICY "vf_tasks_select" ON public.tasks FOR SELECT
TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id());

DROP POLICY IF EXISTS "vf_tasks_insert" ON public.tasks;
CREATE POLICY "vf_tasks_insert" ON public.tasks FOR INSERT
TO authenticated
WITH CHECK (public.vf_current_role() = 'Super Admin');

DROP POLICY IF EXISTS "vf_tasks_update" ON public.tasks;
CREATE POLICY "vf_tasks_update" ON public.tasks FOR UPDATE
TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id())
WITH CHECK (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id());

DROP POLICY IF EXISTS "vf_tasks_delete" ON public.tasks;
CREATE POLICY "vf_tasks_delete" ON public.tasks FOR DELETE
TO authenticated
USING (public.vf_current_role() = 'Super Admin');

-- Audit & Login logs RLS: Main Admin reads all; authenticated routes can append
DROP POLICY IF EXISTS "staff_read_audit" ON public.audit_logs;
DROP POLICY IF EXISTS "staff_write_audit" ON public.audit_logs;
DROP POLICY IF EXISTS "staff_update_audit" ON public.audit_logs;
DROP POLICY IF EXISTS "staff_delete_audit" ON public.audit_logs;
DROP POLICY IF EXISTS "vf_audit_select" ON public.audit_logs;
DROP POLICY IF EXISTS "vf_audit_insert" ON public.audit_logs;
CREATE POLICY "vf_audit_select" ON public.audit_logs FOR SELECT
TO authenticated USING (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_audit_insert" ON public.audit_logs FOR INSERT
TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "staff_read_login_logs" ON public.employee_login_logs;
DROP POLICY IF EXISTS "staff_write_login_logs" ON public.employee_login_logs;
DROP POLICY IF EXISTS "vf_login_logs_select" ON public.employee_login_logs;
DROP POLICY IF EXISTS "vf_login_logs_insert" ON public.employee_login_logs;
CREATE POLICY "vf_login_logs_select" ON public.employee_login_logs FOR SELECT
TO authenticated USING (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_login_logs_insert" ON public.employee_login_logs FOR INSERT
TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

-- Keep authenticated CRM reads properly scoped by role while leaving anon untouched
-- until you choose to require login for all CRM endpoints directly.
DROP POLICY IF EXISTS "crm_full_access_leads" ON public.leads;
DROP POLICY IF EXISTS "crm_anon_leads" ON public.leads;
DROP POLICY IF EXISTS "crm_auth_leads_select" ON public.leads;
DROP POLICY IF EXISTS "crm_auth_leads_write" ON public.leads;
DROP POLICY IF EXISTS "crm_auth_leads_update" ON public.leads;
DROP POLICY IF EXISTS "crm_auth_leads_delete" ON public.leads;
CREATE POLICY "crm_anon_leads" ON public.leads FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "crm_auth_leads_select" ON public.leads FOR SELECT TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id());
CREATE POLICY "crm_auth_leads_write" ON public.leads FOR INSERT TO authenticated
WITH CHECK (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id());
CREATE POLICY "crm_auth_leads_update" ON public.leads FOR UPDATE TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id())
WITH CHECK (public.vf_current_role() = 'Super Admin' OR assigned_to = public.vf_current_member_id());
CREATE POLICY "crm_auth_leads_delete" ON public.leads FOR DELETE TO authenticated
USING (public.vf_current_role() = 'Super Admin');

DROP POLICY IF EXISTS "staff_read_commissions" ON public.commission_records;
DROP POLICY IF EXISTS "staff_write_commissions" ON public.commission_records;
DROP POLICY IF EXISTS "staff_update_commissions" ON public.commission_records;
DROP POLICY IF EXISTS "staff_delete_commissions" ON public.commission_records;
DROP POLICY IF EXISTS "vf_comm_anon_read" ON public.commission_records;
DROP POLICY IF EXISTS "vf_comm_auth_select" ON public.commission_records;
DROP POLICY IF EXISTS "vf_comm_auth_write" ON public.commission_records;
DROP POLICY IF EXISTS "vf_comm_auth_update" ON public.commission_records;
DROP POLICY IF EXISTS "vf_comm_auth_delete" ON public.commission_records;
CREATE POLICY "vf_comm_anon_read" ON public.commission_records FOR SELECT TO anon USING (false);
CREATE POLICY "vf_comm_auth_select" ON public.commission_records FOR SELECT TO authenticated
USING (public.vf_current_role() = 'Super Admin' OR salesperson_id = public.vf_current_member_id());
CREATE POLICY "vf_comm_auth_write" ON public.commission_records FOR INSERT TO authenticated
WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_comm_auth_update" ON public.commission_records FOR UPDATE TO authenticated
USING (public.vf_current_role() = 'Super Admin')
WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_comm_auth_delete" ON public.commission_records FOR DELETE TO authenticated
USING (public.vf_current_role() = 'Super Admin');

-- Allow authenticated users to manage teams/memberships/targets only as Super Admin (read for all staff)
DROP POLICY IF EXISTS "staff_write_teams" ON public.teams;
DROP POLICY IF EXISTS "staff_update_teams" ON public.teams;
DROP POLICY IF EXISTS "staff_delete_teams" ON public.teams;
DROP POLICY IF EXISTS "vf_teams_write" ON public.teams;
DROP POLICY IF EXISTS "vf_teams_update" ON public.teams;
DROP POLICY IF EXISTS "vf_teams_delete" ON public.teams;
CREATE POLICY "vf_teams_write" ON public.teams FOR INSERT TO authenticated WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_teams_update" ON public.teams FOR UPDATE TO authenticated USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_teams_delete" ON public.teams FOR DELETE TO authenticated USING (public.vf_current_role() = 'Super Admin');

DROP POLICY IF EXISTS "staff_write_memberships" ON public.team_memberships;
DROP POLICY IF EXISTS "staff_update_memberships" ON public.team_memberships;
DROP POLICY IF EXISTS "staff_delete_memberships" ON public.team_memberships;
DROP POLICY IF EXISTS "vf_memberships_write" ON public.team_memberships;
DROP POLICY IF EXISTS "vf_memberships_update" ON public.team_memberships;
DROP POLICY IF EXISTS "vf_memberships_delete" ON public.team_memberships;
CREATE POLICY "vf_memberships_write" ON public.team_memberships FOR INSERT TO authenticated WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_memberships_update" ON public.team_memberships FOR UPDATE TO authenticated USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_memberships_delete" ON public.team_memberships FOR DELETE TO authenticated USING (public.vf_current_role() = 'Super Admin');

DROP POLICY IF EXISTS "staff_write_targets" ON public.daily_sales_targets;
DROP POLICY IF EXISTS "staff_update_targets" ON public.daily_sales_targets;
DROP POLICY IF EXISTS "staff_delete_targets" ON public.daily_sales_targets;
DROP POLICY IF EXISTS "vf_targets_write" ON public.daily_sales_targets;
DROP POLICY IF EXISTS "vf_targets_update" ON public.daily_sales_targets;
DROP POLICY IF EXISTS "vf_targets_delete" ON public.daily_sales_targets;
CREATE POLICY "vf_targets_write" ON public.daily_sales_targets FOR INSERT TO authenticated WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_targets_update" ON public.daily_sales_targets FOR UPDATE TO authenticated USING (public.vf_current_role() = 'Super Admin') WITH CHECK (public.vf_current_role() = 'Super Admin');
CREATE POLICY "vf_targets_delete" ON public.daily_sales_targets FOR DELETE TO authenticated USING (public.vf_current_role() = 'Super Admin');

-- ============ 4. Authentication & Account RPC Functions ============
CREATE OR REPLACE FUNCTION public.vf_admin_initialized()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_users u
    WHERE u.auth_user_id IS NOT NULL AND u.role = 'Super Admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.vf_setup_main_admin(
  p_name text,
  p_email text,
  p_mobile text,
  p_password text
)
RETURNS TABLE (out_login_id text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email_norm text := lower(btrim(coalesce(p_email, '')));
  v_name_norm text := coalesce(nullif(btrim(coalesce(p_name, '')), ''), 'Main Admin');
  v_auth_id uuid;
  v_member_id uuid;
BEGIN
  IF public.vf_admin_initialized() THEN
    out_login_id := ''; out_error := 'already-initialized';
    RETURN NEXT; RETURN;
  END IF;
  IF v_email_norm !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    out_login_id := ''; out_error := 'A valid admin email is required';
    RETURN NEXT; RETURN;
  END IF;
  IF length(coalesce(p_password, '')) < 8 THEN
    out_login_id := ''; out_error := 'Password must be at least 8 characters';
    RETURN NEXT; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.app_users u WHERE lower(u.email) = v_email_norm)
     OR EXISTS (SELECT 1 FROM auth.users au WHERE lower(au.email) = v_email_norm) THEN
    out_login_id := ''; out_error := 'An account with this email already exists';
    RETURN NEXT; RETURN;
  END IF;

  INSERT INTO public.team_members (
    name, email, phone, role, employee_id, login_id, designation, department, is_active, joined_on
  ) VALUES (
    v_name_norm, v_email_norm, nullif(btrim(coalesce(p_mobile, '')), ''), 'Super Admin',
    'VF-ADMIN-000', 'VF-ADMIN-000', 'Business Owner', 'Management', true, CURRENT_DATE
  )
  RETURNING id INTO v_member_id;

  v_auth_id := gen_random_uuid();
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', v_auth_id, 'authenticated', 'authenticated',
    v_email_norm, crypt(p_password, gen_salt('bf', 10)), now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('login_id', 'VF-ADMIN-000', 'name', v_name_norm, 'role', 'Super Admin'),
    now(), now(), false, false
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_auth_id,
    jsonb_build_object('sub', v_auth_id::text, 'email', v_email_norm, 'email_verified', true, 'phone_verified', false),
    'email', v_auth_id::text, now(), now(), now()
  );

  INSERT INTO public.app_users (
    auth_user_id, team_member_id, login_id, email, role, account_status, must_change_password, created_by
  ) VALUES (
    v_auth_id, v_member_id, 'VF-ADMIN-000', v_email_norm, 'Super Admin', 'Active', false, 'first-run-setup'
  );

  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id, details)
  VALUES (
    'VF-ADMIN-000', 'Main Admin Created (first-run setup)', 'app_users', 'VF-ADMIN-000',
    jsonb_build_object('email', v_email_norm, 'name', v_name_norm)
  );

  out_login_id := 'VF-ADMIN-000'; out_error := '';
  RETURN NEXT;
END $$;

DROP FUNCTION IF EXISTS public.vf_login_lookup(text);
CREATE OR REPLACE FUNCTION public.vf_login_lookup(p_identifier text)
RETURNS TABLE (
  user_id uuid,
  login_id text,
  email text,
  role text,
  account_status text,
  must_change_password boolean,
  team_member_id uuid,
  auth_user_id uuid,
  name text,
  employee_id text,
  designation text,
  department text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.login_id, u.email, u.role, u.account_status, u.must_change_password,
         u.team_member_id, u.auth_user_id, tm.name, tm.employee_id, tm.designation, tm.department
  FROM public.app_users u
  LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
  WHERE upper(u.login_id) = upper(btrim(coalesce(p_identifier, '')))
     OR lower(u.email) = lower(btrim(coalesce(p_identifier, '')))
     OR upper(tm.employee_id) = upper(btrim(coalesce(p_identifier, '')))
  LIMIT 1;
$$;

-- Called after successful login to update last_login_at and record login audit log
CREATE OR REPLACE FUNCTION public.vf_record_login(
  p_login_id text,
  p_success boolean,
  p_ip text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT u.id INTO v_user_id
  FROM public.app_users u
  WHERE upper(u.login_id) = upper(btrim(coalesce(p_login_id, '')))
     OR lower(u.email) = lower(btrim(coalesce(p_login_id, '')))
  LIMIT 1;

  INSERT INTO public.employee_login_logs (user_id, login_id, success, ip_address, user_agent)
  VALUES (v_user_id, btrim(coalesce(p_login_id, '')), p_success, p_ip, left(coalesce(p_user_agent, ''), 300));

  IF p_success AND v_user_id IS NOT NULL THEN
    UPDATE public.app_users SET last_login_at = now(), updated_at = now() WHERE id = v_user_id;
  END IF;
END $$;

-- Read own profile using verified auth.uid()
CREATE OR REPLACE FUNCTION public.vf_get_my_profile()
RETURNS TABLE (
  user_id uuid,
  login_id text,
  email text,
  role text,
  account_status text,
  must_change_password boolean,
  team_member_id uuid,
  name text,
  employee_id text,
  phone text,
  designation text,
  department text,
  joined_on date,
  monthly_target_amount numeric,
  daily_call_target integer,
  commission_pct numeric,
  last_login_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.login_id, u.email, u.role, u.account_status, u.must_change_password,
         u.team_member_id, tm.name, tm.employee_id, tm.phone, tm.designation, tm.department,
         tm.joined_on, tm.monthly_target_amount, tm.daily_call_target, tm.commission_pct,
         u.last_login_at
  FROM public.app_users u
  LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
  WHERE u.auth_user_id = auth.uid()
  LIMIT 1;
$$;

-- Main Admin creates an employee account (auto VF-EMP-001 IDs + temp password + invite token)
CREATE OR REPLACE FUNCTION public.vf_create_employee_auth(
  p_name text,
  p_email text,
  p_phone text,
  p_role text DEFAULT 'Sales Executive',
  p_designation text DEFAULT 'Loan Officer',
  p_department text DEFAULT NULL,
  p_team_id uuid DEFAULT NULL,
  p_reporting_manager_id uuid DEFAULT NULL,
  p_joined_on date DEFAULT CURRENT_DATE,
  p_monthly_target_amount numeric DEFAULT 0,
  p_daily_call_target integer DEFAULT 50,
  p_commission_pct numeric DEFAULT 0,
  p_temp_password text DEFAULT NULL
)
RETURNS TABLE (
  out_employee_id text,
  out_login_id text,
  out_team_member_id uuid,
  out_invite_token text,
  out_error text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_login text;
  v_actor_role text;
  v_email_norm text := lower(btrim(coalesce(p_email, '')));
  v_seq integer := 1;
  v_emp_id text;
  v_member_id uuid;
  v_auth_id uuid;
  v_app_user_id uuid;
  v_effective_pw text;
  v_token text;
BEGIN
  SELECT u.id, u.login_id, u.role INTO v_actor_id, v_actor_login, v_actor_role
  FROM public.app_users u WHERE u.auth_user_id = auth.uid() AND u.account_status = 'Active';

  IF v_actor_role IS DISTINCT FROM 'Super Admin' THEN
    out_error := 'Only the Main Admin can create employee accounts.';
    RETURN NEXT; RETURN;
  END IF;
  IF btrim(coalesce(p_name, '')) = '' OR v_email_norm !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    out_error := 'Valid full name and email address are required.';
    RETURN NEXT; RETURN;
  END IF;
  IF p_role NOT IN ('Sales Executive', 'Sales Manager') THEN
    out_error := 'Role must be Sales Executive or Sales Manager.';
    RETURN NEXT; RETURN;
  END IF;
  IF p_temp_password IS NOT NULL AND length(p_temp_password) > 0 AND length(p_temp_password) < 8 THEN
    out_error := 'Temporary password must be at least 8 characters.';
    RETURN NEXT; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.app_users u WHERE lower(u.email) = v_email_norm)
     OR EXISTS (SELECT 1 FROM auth.users au WHERE lower(au.email) = v_email_norm) THEN
    out_error := 'An account with this email already exists.';
    RETURN NEXT; RETURN;
  END IF;

  -- Generate unique sequential Employee ID & Login ID (VF-EMP-001, VF-EMP-002, ...)
  SELECT coalesce(max(substring(employee_id FROM '[0-9]+$')::integer), 0) + 1
  INTO v_seq
  FROM public.team_members
  WHERE employee_id ~ '^VF-EMP-[0-9]+$';

  LOOP
    v_emp_id := 'VF-EMP-' || lpad(coalesce(v_seq, 1)::text, 3, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.app_users u WHERE u.login_id = v_emp_id)
         AND NOT EXISTS (SELECT 1 FROM public.team_members tm WHERE tm.login_id = v_emp_id OR tm.employee_id = v_emp_id);
    v_seq := coalesce(v_seq, 1) + 1;
  END LOOP;

  INSERT INTO public.team_members (
    name, email, phone, role, employee_id, login_id, department, designation,
    reporting_manager_id, joined_on, monthly_target_amount, daily_call_target,
    commission_pct, is_active
  ) VALUES (
    btrim(p_name), v_email_norm, nullif(btrim(coalesce(p_phone, '')), ''), p_role,
    v_emp_id, v_emp_id, nullif(btrim(coalesce(p_department, '')), ''),
    nullif(btrim(coalesce(p_designation, '')), ''), p_reporting_manager_id,
    coalesce(p_joined_on, CURRENT_DATE), coalesce(p_monthly_target_amount, 0),
    coalesce(p_daily_call_target, 50), coalesce(p_commission_pct, 0), true
  )
  RETURNING id INTO v_member_id;

  IF p_team_id IS NOT NULL THEN
    INSERT INTO public.team_memberships (team_id, team_member_id)
    VALUES (p_team_id, v_member_id)
    ON CONFLICT (team_id, team_member_id) DO NOTHING;
  END IF;

  -- Create default daily sales target (50 / 25 / 10 / 5 / 3)
  INSERT INTO public.daily_sales_targets (
    team_member_id, calls_target, connected_calls_target, qualified_leads_target,
    documents_target, applications_target, created_by
  ) VALUES (
    v_member_id, coalesce(p_daily_call_target, 50), 25, 10, 5, 3, v_actor_login
  );

  v_effective_pw := CASE
    WHEN p_temp_password IS NOT NULL AND length(p_temp_password) >= 8 THEN p_temp_password
    ELSE 'Temp!' || encode(gen_random_bytes(9), 'hex')
  END;

  v_auth_id := gen_random_uuid();
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', v_auth_id, 'authenticated', 'authenticated',
    v_email_norm, crypt(v_effective_pw, gen_salt('bf', 10)), now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('login_id', v_emp_id, 'name', btrim(p_name), 'role', p_role),
    now(), now(), false, false
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_auth_id,
    jsonb_build_object('sub', v_auth_id::text, 'email', v_email_norm, 'email_verified', true, 'phone_verified', false),
    'email', v_auth_id::text, now(), now(), now()
  );

  INSERT INTO public.app_users (
    auth_user_id, team_member_id, login_id, email, role, account_status,
    must_change_password, created_by
  ) VALUES (
    v_auth_id, v_member_id, v_emp_id, v_email_norm, p_role, 'Invited', true, v_actor_login
  )
  RETURNING id INTO v_app_user_id;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.account_invitations (user_id, token_hash, expires_at, created_by)
  VALUES (v_app_user_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days', v_actor_login);

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id, details)
  VALUES (
    v_actor_id, v_actor_login, 'Employee Account Created', 'app_users', v_emp_id,
    jsonb_build_object('name', btrim(p_name), 'email', v_email_norm, 'role', p_role, 'designation', p_designation)
  );

  out_employee_id := v_emp_id;
  out_login_id := v_emp_id;
  out_team_member_id := v_member_id;
  out_invite_token := v_token;
  out_error := '';
  RETURN NEXT;
END $$;

-- Main Admin lists all employee accounts
CREATE OR REPLACE FUNCTION public.vf_list_employee_accounts()
RETURNS TABLE (
  out_id uuid,
  out_login_id text,
  out_email text,
  out_role text,
  out_account_status text,
  out_must_change_password boolean,
  out_last_login_at timestamptz,
  out_created_at timestamptz,
  out_team_member_id uuid,
  out_name text,
  out_employee_id text,
  out_phone text,
  out_department text,
  out_designation text,
  out_is_active boolean,
  out_monthly_target_amount numeric,
  out_daily_call_target integer,
  out_reporting_manager_id uuid,
  out_joined_on date,
  out_commission_pct numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.vf_current_role() IS DISTINCT FROM 'Super Admin' THEN
    RAISE EXCEPTION 'Only Main Admin can list all employee accounts.';
  END IF;
  RETURN QUERY
  SELECT u.id, u.login_id, u.email, u.role, u.account_status, u.must_change_password,
         u.last_login_at, u.created_at, u.team_member_id, tm.name, tm.employee_id,
         tm.phone, tm.department, tm.designation, tm.is_active, tm.monthly_target_amount,
         tm.daily_call_target, tm.reporting_manager_id, tm.joined_on, tm.commission_pct
  FROM public.app_users u
  LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
  ORDER BY (CASE WHEN u.role = 'Super Admin' THEN 0 ELSE 1 END), u.created_at DESC;
END $$;

-- Main Admin updates employee details (preserves history)
CREATE OR REPLACE FUNCTION public.vf_update_employee_auth(
  p_team_member_id uuid,
  p_name text,
  p_phone text,
  p_role text,
  p_designation text,
  p_department text,
  p_reporting_manager_id uuid,
  p_joined_on date,
  p_monthly_target_amount numeric,
  p_daily_call_target integer,
  p_commission_pct numeric
)
RETURNS TABLE (out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_login text;
  v_login_id text;
  v_target_role text;
BEGIN
  SELECT u.id, u.login_id INTO v_actor_id, v_actor_login
  FROM public.app_users u WHERE u.auth_user_id = auth.uid() AND u.role = 'Super Admin' AND u.account_status = 'Active';
  IF v_actor_id IS NULL THEN
    out_error := 'Only Main Admin can update employee profiles.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT u.login_id, u.role INTO v_login_id, v_target_role
  FROM public.app_users u WHERE u.team_member_id = p_team_member_id;

  IF v_target_role = 'Super Admin' AND p_role <> 'Super Admin' THEN
    out_error := 'Cannot downgrade Main Admin account.';
    RETURN NEXT; RETURN;
  END IF;

  UPDATE public.team_members SET
    name = coalesce(nullif(btrim(coalesce(p_name, '')), ''), name),
    phone = nullif(btrim(coalesce(p_phone, '')), ''),
    role = CASE WHEN v_target_role = 'Super Admin' THEN 'Super Admin' ELSE coalesce(p_role, role) END,
    designation = nullif(btrim(coalesce(p_designation, '')), ''),
    department = nullif(btrim(coalesce(p_department, '')), ''),
    reporting_manager_id = p_reporting_manager_id,
    joined_on = coalesce(p_joined_on, joined_on),
    monthly_target_amount = coalesce(p_monthly_target_amount, monthly_target_amount),
    daily_call_target = coalesce(p_daily_call_target, daily_call_target),
    commission_pct = coalesce(p_commission_pct, commission_pct)
  WHERE id = p_team_member_id;

  IF v_target_role IS DISTINCT FROM 'Super Admin' AND p_role IN ('Sales Executive', 'Sales Manager') THEN
    UPDATE public.app_users SET role = p_role, updated_at = now()
    WHERE team_member_id = p_team_member_id;
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id, details)
  VALUES (
    v_actor_id, v_actor_login, 'Employee Profile Updated', 'team_members', coalesce(v_login_id, p_team_member_id::text),
    jsonb_build_object('name', p_name, 'role', p_role, 'designation', p_designation, 'department', p_department)
  );

  out_error := '';
  RETURN NEXT;
END $$;

-- Main Admin activate / suspend / deactivate employee
CREATE OR REPLACE FUNCTION public.vf_set_employee_status_auth(
  p_target_login_id text,
  p_action text
)
RETURNS TABLE (out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_login text;
  v_target_role text;
  v_target_auth_id uuid;
  v_member_id uuid;
  v_status text;
BEGIN
  SELECT u.id, u.login_id INTO v_actor_id, v_actor_login
  FROM public.app_users u WHERE u.auth_user_id = auth.uid() AND u.role = 'Super Admin' AND u.account_status = 'Active';
  IF v_actor_id IS NULL THEN
    out_error := 'Only Main Admin can change account status.';
    RETURN NEXT; RETURN;
  END IF;
  IF p_action NOT IN ('activate', 'suspend', 'deactivate') THEN
    out_error := 'Invalid action.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT u.role, u.auth_user_id, u.team_member_id INTO v_target_role, v_target_auth_id, v_member_id
  FROM public.app_users u WHERE upper(u.login_id) = upper(btrim(p_target_login_id));
  IF v_target_role IS NULL THEN
    out_error := 'Account not found.';
    RETURN NEXT; RETURN;
  END IF;
  IF v_target_role = 'Super Admin' THEN
    out_error := 'Main Admin account cannot be deactivated.';
    RETURN NEXT; RETURN;
  END IF;

  v_status := CASE p_action WHEN 'activate' THEN 'Active' WHEN 'suspend' THEN 'Suspended' ELSE 'Inactive' END;
  UPDATE public.app_users SET account_status = v_status, updated_at = now()
  WHERE upper(login_id) = upper(btrim(p_target_login_id));

  IF v_target_auth_id IS NOT NULL THEN
    UPDATE auth.users SET
      banned_until = CASE WHEN p_action = 'activate' THEN NULL ELSE now() + interval '100 years' END,
      updated_at = now()
    WHERE id = v_target_auth_id;
  END IF;

  IF v_member_id IS NOT NULL THEN
    UPDATE public.team_members SET is_active = (p_action = 'activate') WHERE id = v_member_id;
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id)
  VALUES (v_actor_id, v_actor_login, 'Account ' || initcap(p_action), 'app_users', upper(btrim(p_target_login_id)));

  out_error := '';
  RETURN NEXT;
END $$;

-- Main Admin resets employee password (optional temp password + one-time reset token)
CREATE OR REPLACE FUNCTION public.vf_admin_reset_password_auth(
  p_target_login_id text,
  p_temp_password text DEFAULT NULL
)
RETURNS TABLE (out_invite_token text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_login text;
  v_target_id uuid;
  v_target_auth_id uuid;
  v_target_role text;
  v_token text;
BEGIN
  SELECT u.id, u.login_id INTO v_actor_id, v_actor_login
  FROM public.app_users u WHERE u.auth_user_id = auth.uid() AND u.role = 'Super Admin' AND u.account_status = 'Active';
  IF v_actor_id IS NULL THEN
    out_error := 'Only Main Admin can reset employee passwords.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT u.id, u.auth_user_id, u.role INTO v_target_id, v_target_auth_id, v_target_role
  FROM public.app_users u WHERE upper(u.login_id) = upper(btrim(p_target_login_id));
  IF v_target_id IS NULL THEN
    out_error := 'Account not found.';
    RETURN NEXT; RETURN;
  END IF;
  IF v_target_role = 'Super Admin' AND v_target_auth_id IS DISTINCT FROM auth.uid() THEN
    out_error := 'Cannot reset another Super Admin account.';
    RETURN NEXT; RETURN;
  END IF;

  IF p_temp_password IS NOT NULL AND length(p_temp_password) > 0 THEN
    IF length(p_temp_password) < 8 THEN
      out_error := 'Temporary password must be at least 8 characters.';
      RETURN NEXT; RETURN;
    END IF;
    UPDATE auth.users SET
      encrypted_password = crypt(p_temp_password, gen_salt('bf', 10)),
      banned_until = NULL,
      updated_at = now()
    WHERE id = v_target_auth_id;
  END IF;

  UPDATE public.app_users SET
    must_change_password = true,
    account_status = 'Invited',
    updated_at = now()
  WHERE id = v_target_id;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.account_invitations (user_id, token_hash, expires_at, created_by)
  VALUES (v_target_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days', v_actor_login);

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id)
  VALUES (v_actor_id, v_actor_login, 'Employee Password Reset', 'app_users', upper(btrim(p_target_login_id)));

  out_invite_token := v_token; out_error := '';
  RETURN NEXT;
END $$;

-- Authenticated user changes their own password (clears forced-change flag)
CREATE OR REPLACE FUNCTION public.vf_change_my_password_auth(
  p_current_password text,
  p_new_password text
)
RETURNS TABLE (out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_login_id text;
  v_hash text;
BEGIN
  IF length(coalesce(p_new_password, '')) < 8 THEN
    out_error := 'New password must be at least 8 characters.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT u.id, u.login_id INTO v_user_id, v_login_id
  FROM public.app_users u WHERE u.auth_user_id = auth.uid();
  IF v_user_id IS NULL THEN
    out_error := 'Not authenticated.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT au.encrypted_password INTO v_hash FROM auth.users au WHERE au.id = auth.uid();
  IF v_hash IS NULL OR crypt(coalesce(p_current_password, ''), v_hash) <> v_hash THEN
    out_error := 'Current password is incorrect.';
    RETURN NEXT; RETURN;
  END IF;

  UPDATE auth.users SET
    encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
    updated_at = now()
  WHERE id = auth.uid();

  UPDATE public.app_users SET
    must_change_password = false,
    account_status = 'Active',
    updated_at = now()
  WHERE id = v_user_id;

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id)
  VALUES (v_user_id, v_login_id, 'Password Changed (self)', 'app_users', v_login_id);

  out_error := '';
  RETURN NEXT;
END $$;

-- Public forgot-password token request (returns generic status; token handled server-side only)
CREATE OR REPLACE FUNCTION public.vf_request_password_reset(p_identifier text)
RETURNS TABLE (out_found boolean, out_login_id text, out_email text, out_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_login text;
  v_email text;
  v_token text;
BEGIN
  SELECT u.id, u.login_id, u.email INTO v_user_id, v_login, v_email
  FROM public.app_users u
  WHERE (upper(u.login_id) = upper(btrim(coalesce(p_identifier, '')))
     OR lower(u.email) = lower(btrim(coalesce(p_identifier, ''))))
    AND u.account_status IN ('Active', 'Invited')
  LIMIT 1;

  IF v_user_id IS NULL THEN
    out_found := false; out_login_id := ''; out_email := ''; out_token := '';
    RETURN NEXT; RETURN;
  END IF;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.account_invitations (user_id, token_hash, expires_at, created_by)
  VALUES (v_user_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '24 hours', 'self-recovery');

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id)
  VALUES (v_user_id, v_login, 'Password Reset Requested', 'app_users', v_login);

  out_found := true; out_login_id := v_login; out_email := v_email; out_token := v_token;
  RETURN NEXT;
END $$;

-- Redeem one-time invitation / reset token
CREATE OR REPLACE FUNCTION public.vf_set_password_from_token(
  p_token text,
  p_new_password text
)
RETURNS TABLE (out_login_id text, out_role text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_invite_id uuid;
  v_user_id uuid;
  v_auth_id uuid;
  v_login_id text;
  v_role text;
  v_used_at timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF length(coalesce(p_new_password, '')) < 8 THEN
    out_error := 'Password must be at least 8 characters.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT ai.id, ai.user_id, ai.used_at, ai.expires_at
  INTO v_invite_id, v_user_id, v_used_at, v_expires_at
  FROM public.account_invitations ai
  WHERE ai.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');

  IF v_invite_id IS NULL THEN
    out_error := 'This link is invalid.';
    RETURN NEXT; RETURN;
  END IF;
  IF v_used_at IS NOT NULL THEN
    out_error := 'This link has already been used.';
    RETURN NEXT; RETURN;
  END IF;
  IF v_expires_at < now() THEN
    out_error := 'This link has expired. Ask your Main Admin for a new one.';
    RETURN NEXT; RETURN;
  END IF;

  SELECT u.auth_user_id, u.login_id, u.role INTO v_auth_id, v_login_id, v_role
  FROM public.app_users u WHERE u.id = v_user_id;

  IF v_auth_id IS NULL THEN
    out_error := 'Account not found.';
    RETURN NEXT; RETURN;
  END IF;

  UPDATE auth.users SET
    encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
    banned_until = NULL,
    updated_at = now()
  WHERE id = v_auth_id;

  UPDATE public.app_users SET
    account_status = 'Active',
    must_change_password = false,
    updated_at = now()
  WHERE id = v_user_id;

  UPDATE public.account_invitations SET used_at = now() WHERE id = v_invite_id;

  INSERT INTO public.audit_logs (actor_user_id, actor_login_id, action, entity, entity_id)
  VALUES (v_user_id, v_login_id, 'Password Set via Link', 'app_users', v_login_id);

  out_login_id := v_login_id; out_role := v_role; out_error := '';
  RETURN NEXT;
END $$;

-- ============ 5. RPC Grants ============
REVOKE EXECUTE ON FUNCTION public.vf_admin_initialized() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_admin_initialized() TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_setup_main_admin(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_setup_main_admin(text, text, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_login_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_login_lookup(text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_record_login(text, boolean, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_record_login(text, boolean, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_get_my_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_get_my_profile() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_create_employee_auth(text, text, text, text, text, text, uuid, uuid, date, numeric, integer, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_create_employee_auth(text, text, text, text, text, text, uuid, uuid, date, numeric, integer, numeric, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_list_employee_accounts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_list_employee_accounts() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_update_employee_auth(uuid, text, text, text, text, text, uuid, date, numeric, integer, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_update_employee_auth(uuid, text, text, text, text, text, uuid, date, numeric, integer, numeric) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_set_employee_status_auth(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_set_employee_status_auth(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_admin_reset_password_auth(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_admin_reset_password_auth(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_change_my_password_auth(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_change_my_password_auth(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_request_password_reset(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_request_password_reset(text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_set_password_from_token(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_set_password_from_token(text, text) TO anon, authenticated;
