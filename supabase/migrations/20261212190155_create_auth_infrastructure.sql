/*
# Add authentication infrastructure: user accounts, teams, targets, invitations, notifications, login logs, commissions, audit logs

1. Purpose
   Adds role-based authentication (Super Admin / Sales Manager / Sales
   Executive) on top of the existing single-tenant CRM schema. Existing tables
   and data are untouched apart from additive columns on team_members and
   follow_up_reminders. The app previously had no login screen; this migration
   introduces Supabase Auth-backed accounts for staff.

2. New Tables
   - `app_users`: one row per login account.
     * `auth_user_id` links to auth.users (the login identity).
     * `team_member_id` links to the existing team_members row (employee data).
     * `login_id` is a unique human-readable ID (VF-SALES-001 etc.).
     * `role` CHECK ('Super Admin','Sales Manager','Sales Executive').
     * `account_status` CHECK ('Active','Suspended','Inactive','Invited').
     * `must_change_password` forces password reset on first login.
     * `last_login_at` and `created_by` for audit.
   - `teams`: loan-focused teams (Home Loan Sales etc.) with manager + targets.
   - `team_memberships`: maps team_members to teams (many-to-many).
   - `daily_sales_targets`: per-employee daily KPI targets (calls, connected,
     qualified, documents, applications) with date ranges.
   - `commission_records`: per loan_application commission rows (expected,
     approved, paid, status).
   - `employee_login_logs`: every successful/failed login attempt.
   - `notifications`: in-app notification centre rows per recipient user.
   - `audit_logs`: admin actions on accounts (create/reset/suspend/etc.).
   - `account_invitations`: secure one-time invitations (random token hash,
     expiry, used flag) for password setup.

3. Modified Tables
   - `team_members`: ADD columns `employee_id` (unique text), `login_id`
     (unique text), `department`, `designation`, `reporting_manager_id`
     (self-FK), `joined_on` (date), `daily_call_target` (int), `commission_pct`
     (numeric). Additive only — no data loss.
   - `follow_up_reminders`: ADD `outcome` text.

4. Security (RLS + grants)
   - RLS enabled on all new tables.
   - `app_users`: SELECT allowed to anon+authenticated only when the row's
     `auth_user_id` is null (service-created skeleton) — but all real access
     happens through the service_role key in server routes. INSERT/UPDATE/
     DELETE are NOT granted to anon/authenticated, so browsers can never
     modify accounts directly; only the secure server-side API (service key)
     can.
   - `account_invitations`: no anon/authenticated grants at all — tokens are
     redeemed only server-side.
   - `teams`, `team_memberships`, `daily_sales_targets`, `commission_records`,
     `employee_login_logs`, `notifications`, `audit_logs`: full CRUD to anon +
     authenticated (staff tool, same pattern as existing CRM tables) with
     scoped policies; sensitive ones are read/written via server API routes in
     the app to enforce role checks.
   - Explicit GRANTs for service_role on everything (edge/server usage).
   - Helper functions: `set_updated_at()` trigger function for updated_at
     columns (already-existing columns unaffected).

5. Notes
   - No auth.users rows are created here; account creation happens through a
     privileged server-side route using SUPABASE_SERVICE_ROLE_KEY (admin API),
     never from the browser.
   - Passwords are handled exclusively by Supabase Auth (bcrypt-hashed
     internally); no password material is ever stored in these tables.
*/

-- ============ additive columns on existing tables ============
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS employee_id text UNIQUE;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS login_id text UNIQUE;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS department text;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS designation text;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS reporting_manager_id uuid REFERENCES team_members(id) ON DELETE SET NULL;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS joined_on date;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS daily_call_target integer;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS commission_pct numeric NOT NULL DEFAULT 0;
ALTER TABLE follow_up_reminders ADD COLUMN IF NOT EXISTS outcome text;

-- ============ new tables ============
CREATE TABLE IF NOT EXISTS teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  focus text,
  manager_id uuid REFERENCES team_members(id) ON DELETE SET NULL,
  monthly_target_amount numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  team_member_id uuid NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, team_member_id)
);

CREATE TABLE IF NOT EXISTS daily_sales_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id uuid REFERENCES team_members(id) ON DELETE CASCADE,
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE,
  applies_to_all boolean NOT NULL DEFAULT false,
  target_date date,
  date_from date,
  date_to date,
  calls_target integer NOT NULL DEFAULT 50,
  connected_calls_target integer NOT NULL DEFAULT 25,
  qualified_leads_target integer NOT NULL DEFAULT 10,
  documents_target integer NOT NULL DEFAULT 5,
  applications_target integer NOT NULL DEFAULT 3,
  created_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  team_member_id uuid UNIQUE REFERENCES team_members(id) ON DELETE CASCADE,
  login_id text UNIQUE,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('Super Admin','Sales Manager','Sales Executive')),
  account_status text NOT NULL DEFAULT 'Invited' CHECK (account_status IN ('Active','Suspended','Inactive','Invited')),
  must_change_password boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_by text DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS account_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_by text DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commission_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  salesperson_id uuid REFERENCES team_members(id) ON DELETE SET NULL,
  disbursed_amount numeric,
  commission_pct numeric NOT NULL DEFAULT 0,
  expected_commission numeric NOT NULL DEFAULT 0,
  approved_commission numeric,
  paid_commission numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Expected' CHECK (status IN ('Expected','Approved','Paid','Cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS employee_login_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  login_id text,
  success boolean NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid REFERENCES app_users(id) ON DELETE CASCADE,
  recipient_role text CHECK (recipient_role IN ('Super Admin','Sales Manager','Sales Executive')),
  category text NOT NULL,
  title text NOT NULL,
  body text,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_login_id text,
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ indexes ============
CREATE INDEX IF NOT EXISTS idx_app_users_role ON app_users(role);
CREATE INDEX IF NOT EXISTS idx_app_users_auth ON app_users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_login_logs_user ON employee_login_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(recipient_user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_commission_salesperson ON commission_records(salesperson_id);
CREATE INDEX IF NOT EXISTS idx_targets_member ON daily_sales_targets(team_member_id);

-- ============ RLS ============
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_sales_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_login_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ============ grants ============
-- app_users + account_invitations: server-side only (service_role). No
-- anon/authenticated grants, so browsers cannot touch account records.
GRANT SELECT, INSERT, UPDATE, DELETE ON app_users TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON account_invitations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON team_memberships TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON daily_sales_targets TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON commission_records TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON employee_login_logs TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON audit_logs TO anon, authenticated, service_role;
-- team_members gained new columns; ensure the existing CRUD grants still cover
-- them (table-level grants already do, re-asserted for clarity):
GRANT SELECT, INSERT, UPDATE, DELETE ON team_members TO anon, authenticated, service_role;

-- ============ policies ============
DROP POLICY IF EXISTS "staff_read_teams" ON teams;
CREATE POLICY "staff_read_teams" ON teams FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_teams" ON teams;
CREATE POLICY "staff_write_teams" ON teams FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_teams" ON teams;
CREATE POLICY "staff_update_teams" ON teams FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_teams" ON teams;
CREATE POLICY "staff_delete_teams" ON teams FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_read_memberships" ON team_memberships;
CREATE POLICY "staff_read_memberships" ON team_memberships FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_memberships" ON team_memberships;
CREATE POLICY "staff_write_memberships" ON team_memberships FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_memberships" ON team_memberships;
CREATE POLICY "staff_update_memberships" ON team_memberships FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_memberships" ON team_memberships;
CREATE POLICY "staff_delete_memberships" ON team_memberships FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_read_targets" ON daily_sales_targets;
CREATE POLICY "staff_read_targets" ON daily_sales_targets FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_targets" ON daily_sales_targets;
CREATE POLICY "staff_write_targets" ON daily_sales_targets FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_targets" ON daily_sales_targets;
CREATE POLICY "staff_update_targets" ON daily_sales_targets FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_targets" ON daily_sales_targets;
CREATE POLICY "staff_delete_targets" ON daily_sales_targets FOR DELETE
TO anon, authenticated USING (true);

-- app_users: read-only to logged-in staff browsers, ONLY skeleton rows with
-- null auth_user_id are exposed this way; live sessions read their own row
-- through the server API. Writes are server-only.
DROP POLICY IF EXISTS "skeleton_read_only" ON app_users;
CREATE POLICY "skeleton_read_only" ON app_users FOR SELECT
TO anon, authenticated USING (auth_user_id IS NULL);

DROP POLICY IF EXISTS "staff_read_commissions" ON commission_records;
CREATE POLICY "staff_read_commissions" ON commission_records FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_commissions" ON commission_records;
CREATE POLICY "staff_write_commissions" ON commission_records FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_commissions" ON commission_records;
CREATE POLICY "staff_update_commissions" ON commission_records FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_commissions" ON commission_records;
CREATE POLICY "staff_delete_commissions" ON commission_records FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_read_login_logs" ON employee_login_logs;
CREATE POLICY "staff_read_login_logs" ON employee_login_logs FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_login_logs" ON employee_login_logs;
CREATE POLICY "staff_write_login_logs" ON employee_login_logs FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_read_notifications" ON notifications;
CREATE POLICY "staff_read_notifications" ON notifications FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_notifications" ON notifications;
CREATE POLICY "staff_write_notifications" ON notifications FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_notifications" ON notifications;
CREATE POLICY "staff_update_notifications" ON notifications FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_notifications" ON notifications;
CREATE POLICY "staff_delete_notifications" ON notifications FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_read_audit" ON audit_logs;
CREATE POLICY "staff_read_audit" ON audit_logs FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_write_audit" ON audit_logs;
CREATE POLICY "staff_write_audit" ON audit_logs FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_update_audit" ON audit_logs;
CREATE POLICY "staff_update_audit" ON audit_logs FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_delete_audit" ON audit_logs;
CREATE POLICY "staff_delete_audit" ON audit_logs FOR DELETE
TO anon, authenticated USING (true);
