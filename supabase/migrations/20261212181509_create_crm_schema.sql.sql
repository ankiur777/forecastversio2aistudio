/*
# Create CRM module schema (leads, activities, documents, calculators, applications, team)

1. Purpose
   Adds the Smart CRM + calculator suite backend to the existing Vidhata
   Finance schema. Existing tables (lenders, loan_products, forecasts,
   policy_updates, app_settings) are untouched.

2. New Tables
   - `team_members`: salespeople/managers/admins with role + optional login email.
   - `lead_sources`: name + is_active for lead origin tracking (seeded defaults).
   - `leads`: full lead record (contact, loan requirement, priority, status,
     assigned salesperson, source, follow-up date, archive flag).
   - `lead_status_history`: one row per status change (old, new, when, by whom).
   - `call_logs`: manual call records per lead.
   - `meeting_logs`: scheduled/completed meetings per lead.
   - `customer_notes`: title + description notes per lead.
   - `follow_up_reminders`: date/time, type, description, status per lead.
   - `customer_documents`: metadata for uploaded docs (category, verification
     status, storage path, uploaded_by). Files live in a private storage bucket.
   - `calculator_history`: saved calculator runs (type, inputs JSON, results
     JSON, optional lead link, notes, salesperson).
   - `loan_applications`: applications to banks (status, sanctioned amount,
     rejection reason, disbursement status) linked to leads.
   - `crm_activity_logs`: generic activity timeline entries.

3. Security
   - RLS enabled on every new table.
   - Single-tenant internal DSA tool with no sign-in screen (matches Phase 1):
     policies target `anon, authenticated` and allow full CRUD on CRM records.
   - Explicit GRANTs for anon, authenticated and service_role.
   - customer_documents stores metadata only; actual files belong in a private
     storage bucket (public access denied by default).

4. Notes
   - Defaults seeded for lead_sources and default pipeline statuses are stored
     as rows in lead_sources and as a check-list of statuses in app code, so
     admins can add custom sources without a migration.
   - No destructive operations; idempotent CREATE IF NOT EXISTS used.
*/

CREATE TABLE IF NOT EXISTS team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE,
  phone text,
  role text NOT NULL DEFAULT 'Sales Executive' CHECK (role IN ('Super Admin','Sales Manager','Sales Executive')),
  is_active boolean NOT NULL DEFAULT true,
  monthly_target_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lead_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  is_custom boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name text NOT NULL,
  mobile text NOT NULL,
  alternate_mobile text,
  email text,
  city text,
  state text,
  pincode text,
  lead_source text NOT NULL DEFAULT 'Other',
  loan_category text NOT NULL DEFAULT 'Personal Loan',
  required_loan_amount numeric NOT NULL DEFAULT 0,
  employment_type text,
  monthly_income numeric,
  cibil_score integer,
  assigned_to uuid REFERENCES team_members(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'Warm' CHECK (priority IN ('Hot','Warm','Cold','Urgent')),
  status text NOT NULL DEFAULT 'New Lead',
  next_follow_up_date date,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lead_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  old_status text,
  new_status text NOT NULL,
  changed_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  call_date date NOT NULL DEFAULT CURRENT_DATE,
  call_time text,
  duration_minutes integer,
  call_type text CHECK (call_type IN ('Incoming','Outgoing')),
  outcome text NOT NULL,
  interest_level text,
  summary text,
  next_action text,
  next_follow_up_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS meeting_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  meeting_date date NOT NULL,
  meeting_time text,
  location text,
  meeting_type text NOT NULL DEFAULT 'Offline' CHECK (meeting_type IN ('Online','Offline')),
  notes text,
  outcome text,
  next_action text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL,
  created_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS follow_up_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  due_time text,
  follow_up_type text NOT NULL DEFAULT 'Call' CHECK (follow_up_type IN ('Call','Meeting','WhatsApp','Email','Site Visit','Other')),
  description text,
  assigned_to uuid REFERENCES team_members(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Completed','Cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  category text NOT NULL DEFAULT 'Other Supporting Document',
  verification_status text NOT NULL DEFAULT 'Uploaded' CHECK (verification_status IN ('Pending','Uploaded','Under Verification','Verified','Rejected','Expired')),
  verification_remarks text,
  uploaded_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS calculator_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  calculator_type text NOT NULL,
  inputs jsonb NOT NULL,
  results jsonb NOT NULL,
  notes text,
  salesperson text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loan_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  bank_name text NOT NULL,
  product_name text,
  application_status text NOT NULL DEFAULT 'Application Submitted' CHECK (application_status IN ('Application Submitted','Login Completed','Under Bank Processing','Query Raised','Sanctioned','Rejected','Disbursed')),
  applied_amount numeric,
  approved_amount numeric,
  interest_rate numeric,
  rejection_reason text,
  disbursement_status text NOT NULL DEFAULT 'Pending' CHECK (disbursement_status IN ('Pending','Disbursed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  activity_type text NOT NULL,
  description text NOT NULL,
  performed_by text DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_up_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE calculator_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_activity_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON team_members TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON lead_sources TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON leads TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON lead_status_history TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON call_logs TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON meeting_logs TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customer_notes TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON follow_up_reminders TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customer_documents TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON calculator_history TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON loan_applications TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON crm_activity_logs TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "crm_full_access_team_members" ON team_members;
CREATE POLICY "crm_full_access_team_members" ON team_members
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_lead_sources" ON lead_sources;
CREATE POLICY "crm_full_access_lead_sources" ON lead_sources
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_leads" ON leads;
CREATE POLICY "crm_full_access_leads" ON leads
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_status_history" ON lead_status_history;
CREATE POLICY "crm_full_access_status_history" ON lead_status_history
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_call_logs" ON call_logs;
CREATE POLICY "crm_full_access_call_logs" ON call_logs
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_meeting_logs" ON meeting_logs;
CREATE POLICY "crm_full_access_meeting_logs" ON meeting_logs
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_notes" ON customer_notes;
CREATE POLICY "crm_full_access_notes" ON customer_notes
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_reminders" ON follow_up_reminders;
CREATE POLICY "crm_full_access_reminders" ON follow_up_reminders
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_documents" ON customer_documents;
CREATE POLICY "crm_full_access_documents" ON customer_documents
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_calc_history" ON calculator_history;
CREATE POLICY "crm_full_access_calc_history" ON calculator_history
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_applications" ON loan_applications;
CREATE POLICY "crm_full_access_applications" ON loan_applications
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "crm_full_access_activity" ON crm_activity_logs;
CREATE POLICY "crm_full_access_activity" ON crm_activity_logs
TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads(mobile);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(next_follow_up_date);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead ON call_logs(lead_id);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON follow_up_reminders(due_date);
CREATE INDEX IF NOT EXISTS idx_calc_history_lead ON calculator_history(lead_id);
CREATE INDEX IF NOT EXISTS idx_applications_lead ON loan_applications(lead_id);

INSERT INTO lead_sources (name) VALUES
  ('Website'), ('Facebook Ads'), ('Instagram Ads'), ('Google Ads'), ('WhatsApp'),
  ('Referral'), ('Telecalling'), ('Field Sales'), ('Existing Customer'),
  ('Partner Reference'), ('Other')
ON CONFLICT (name) DO NOTHING;