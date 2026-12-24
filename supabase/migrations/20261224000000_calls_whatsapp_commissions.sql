/*
# Vidhata Finance — Call Logs + WhatsApp Automation + DSA Commission Management
Idempotent, backward-compatible migration extending existing tables and adding
only the genuinely missing tables. Reuses leads, call_logs, team_members,
lenders, loan_applications, commission_records, sub_dsas, and audit_logs.
*/

-- ============ 1. Call Logs Extensions (reuses public.call_logs) ============
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS customer_mobile text;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS employee_name text;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS call_purpose text;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS loan_category text;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS follow_up_status text NOT NULL DEFAULT 'Pending';
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_call_logs_emp_date ON public.call_logs(employee_id, call_date DESC);

-- ============ 2. WhatsApp Consent Columns on Existing Leads ============
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_opt_in boolean NOT NULL DEFAULT true;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_opted_out_at timestamptz;

-- ============ 3. Official WhatsApp Cloud API Tables ============
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
  id text PRIMARY KEY DEFAULT 'default',
  business_phone_number text,
  phone_number_id text,
  waba_id text,
  access_token_enc text,
  webhook_verify_token_enc text,
  app_secret_enc text,
  is_enabled boolean NOT NULL DEFAULT false,
  connection_status text NOT NULL DEFAULT 'not_configured',
  last_status text,
  last_checked_at timestamptz,
  last_tested_at timestamptz,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL UNIQUE,
  name text NOT NULL,
  meta_template_name text,
  category text NOT NULL DEFAULT 'UTILITY',
  language_code text NOT NULL DEFAULT 'en',
  body_text text NOT NULL,
  approval_status text NOT NULL DEFAULT 'DRAFT'
    CHECK (approval_status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED')),
  allow_edit boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key text NOT NULL UNIQUE,
  name text NOT NULL,
  trigger_event text NOT NULL
    CHECK (trigger_event IN (
      'new_lead_created',
      'documents_pending',
      'application_submitted',
      'application_status_changed',
      'followup_due'
    )),
  template_key text REFERENCES public.whatsapp_templates(template_key) ON DELETE SET NULL,
  condition_notes text,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_enabled boolean NOT NULL DEFAULT false,
  recipient_type text NOT NULL DEFAULT 'customer' CHECK (recipient_type IN ('customer', 'employee')),
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  employee_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  employee_name text,
  direction text NOT NULL CHECK (direction IN ('outgoing', 'incoming')),
  to_phone text,
  from_phone text,
  wa_message_id text UNIQUE,
  idempotency_key text UNIQUE,
  template_key text,
  message_type text NOT NULL DEFAULT 'text',
  body text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received', 'skipped')),
  failure_reason text,
  delivered_at timestamptz,
  read_at timestamptz,
  automation_rule_id uuid REFERENCES public.whatsapp_automation_rules(id) ON DELETE SET NULL,
  ai_assisted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_messages_lead ON public.whatsapp_messages(lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_messages_status ON public.whatsapp_messages(status);

-- Seed the 9 required WhatsApp templates (DRAFT until approved in Meta Business Manager)
INSERT INTO public.whatsapp_templates (template_key, name, meta_template_name, body_text, approval_status) VALUES
  ('welcome_message', 'Welcome Message', 'vf_welcome_message', 'Hello {{customer_name}}, thank you for connecting with Vidhata Finance regarding your {{loan_type}} enquiry. {{employee_name}} will assist you shortly. Reply STOP anytime to opt out.', 'DRAFT'),
  ('new_enquiry_confirmation', 'New Enquiry Confirmation', 'vf_enquiry_confirmation', 'Hi {{customer_name}}, we have received your {{loan_type}} enquiry for {{loan_amount}}. Our advisor {{employee_name}} will contact you soon.', 'DRAFT'),
  ('document_required', 'Document Required', 'vf_document_required', 'Hello {{customer_name}}, to proceed with your {{loan_type}} application ({{loan_amount}}), please share the required KYC and income documents with {{employee_name}}.', 'DRAFT'),
  ('document_pending_reminder', 'Document Pending Reminder', 'vf_document_pending', 'Gentle reminder {{customer_name}}: a few documents are still pending for your {{loan_type}} file. Please share them with {{employee_name}} so we can proceed.', 'DRAFT'),
  ('application_submitted', 'Application Submitted', 'vf_application_submitted', 'Hi {{customer_name}}, your {{loan_type}} application for {{loan_amount}} has been submitted. Current status: {{application_status}}. We will keep you updated.', 'DRAFT'),
  ('application_status_update', 'Application Status Update', 'vf_application_status', 'Update for {{customer_name}}: your {{loan_type}} application status is now "{{application_status}}". Reach out to {{employee_name}} for any questions.', 'DRAFT'),
  ('loan_sanctioned', 'Loan Sanctioned', 'vf_loan_sanctioned', 'Congratulations {{customer_name}}! Your {{loan_type}} application has been sanctioned ({{loan_amount}}). {{employee_name}} will guide you through disbursement steps.', 'DRAFT'),
  ('loan_disbursed', 'Loan Disbursed', 'vf_loan_disbursed', 'Dear {{customer_name}}, your {{loan_type}} ({{loan_amount}}) has been disbursed. Thank you for choosing Vidhata Finance!', 'DRAFT'),
  ('followup_reminder', 'Follow-up Reminder', 'vf_followup_reminder', 'Hi {{customer_name}}, checking in on your {{loan_type}} requirement ({{loan_amount}}). Let {{employee_name}} know a convenient time to connect.', 'DRAFT')
ON CONFLICT (template_key) DO NOTHING;

INSERT INTO public.whatsapp_automation_rules (rule_key, name, trigger_event, template_key, condition_notes, is_enabled, recipient_type) VALUES
  ('on_new_lead', 'New Lead Welcome', 'new_lead_created', 'welcome_message', 'Requires customer opt-in and approved Meta template.', false, 'customer'),
  ('on_docs_pending', 'Documents Pending Reminder', 'documents_pending', 'document_pending_reminder', 'Triggers once per day max per opted-in lead.', false, 'customer'),
  ('on_app_submitted', 'Application Submitted Confirmation', 'application_submitted', 'application_submitted', 'Triggers when loan application is created.', false, 'customer'),
  ('on_app_status', 'Application Status Change Notification', 'application_status_changed', 'application_status_update', 'Triggers when status updates (e.g. Sanctioned/Disbursed).', false, 'customer'),
  ('on_followup_due', 'Follow-up Due Reminder', 'followup_due', 'followup_reminder', 'Employee reminder when follow-up reminder is due today.', false, 'employee')
ON CONFLICT (rule_key) DO NOTHING;

-- ============ 4. DSA Commission Agreements & Payout Tables ============
CREATE TABLE IF NOT EXISTS public.commission_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_id uuid REFERENCES public.lenders(id) ON DELETE SET NULL,
  partner_name text NOT NULL,
  loan_category text NOT NULL,
  commission_type text NOT NULL DEFAULT 'percentage' CHECK (commission_type IN ('percentage', 'fixed', 'slab')),
  commission_rate numeric(7,4) NOT NULL DEFAULT 0 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  fixed_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (fixed_amount >= 0),
  slabs jsonb NOT NULL DEFAULT '[]'::jsonb,
  min_disbursement numeric(16,2) NOT NULL DEFAULT 0 CHECK (min_disbursement >= 0),
  effective_from date,
  valid_until date,
  tds_pct numeric(5,2) NOT NULL DEFAULT 5 CHECK (tds_pct >= 0 AND tds_pct <= 50),
  other_deduction_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (other_deduction_pct >= 0 AND other_deduction_pct <= 50),
  payout_conditions text,
  remarks text,
  is_active boolean NOT NULL DEFAULT true,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_scope text NOT NULL CHECK (rule_scope IN ('employee', 'role', 'sub_dsa')),
  team_member_id uuid REFERENCES public.team_members(id) ON DELETE CASCADE,
  sub_dsa_id uuid REFERENCES public.sub_dsas(id) ON DELETE CASCADE,
  role_name text,
  loan_category text NOT NULL DEFAULT 'All',
  share_pct numeric(6,2) NOT NULL DEFAULT 0 CHECK (share_pct >= 0 AND share_pct <= 100),
  incentive_flat numeric(14,2) NOT NULL DEFAULT 0 CHECK (incentive_flat >= 0),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commission_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id text NOT NULL,
  source_file_name text,
  partner_name text,
  application_ref text,
  customer_name text,
  transaction_ref text,
  loan_amount numeric(16,2) DEFAULT 0,
  expected_amount numeric(14,2) DEFAULT 0,
  claimed_amount numeric(14,2) DEFAULT 0,
  approved_amount numeric(14,2) DEFAULT 0,
  received_amount numeric(14,2) DEFAULT 0,
  tds_amount numeric(14,2) DEFAULT 0,
  difference_amount numeric(14,2) DEFAULT 0,
  match_status text NOT NULL DEFAULT 'unmatched'
    CHECK (match_status IN ('matched', 'mismatched', 'unmatched', 'duplicate')),
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review', 'confirmed', 'disputed', 'ignored')),
  commission_record_id uuid REFERENCES public.commission_records(id) ON DELETE SET NULL,
  reviewed_by text,
  reviewed_at timestamptz,
  notes text,
  uploaded_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Additive columns on existing commission_records (zero loss of existing rows!)
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS partner_name text;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS agreement_id uuid REFERENCES public.commission_agreements(id) ON DELETE SET NULL;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS loan_category text;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS disbursement_date date;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS claimed_commission numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS tds_deducted numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS other_deductions numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS net_commission numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS incentive_amount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS employee_commission_payable numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS employee_commission_paid numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS payout_remarks text;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS status_updated_at timestamptz;

-- Expand status CHECK on commission_records to allow all 10 DSA pipeline statuses + existing legacy statuses
DO $$
DECLARE
  v_con text;
BEGIN
  FOR v_con IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'commission_records'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.commission_records DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;
END $$;

ALTER TABLE public.commission_records
  ADD CONSTRAINT commission_records_status_check CHECK (status IN (
    'Not Eligible',
    'Expected',
    'Disbursement Confirmed',
    'Submitted for Commission',
    'Under Process',
    'Approved',
    'Received',
    'Partially Received',
    'Disputed',
    'Paid to Employee',
    'Paid',
    'Cancelled'
  ));

-- ============ 5. Strict Role-Based RLS & Privileges ============
ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_reconciliations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.whatsapp_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.whatsapp_settings TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.whatsapp_templates,
  public.whatsapp_automation_rules,
  public.whatsapp_messages,
  public.commission_agreements,
  public.employee_commission_rules,
  public.commission_reconciliations
TO authenticated, service_role;

REVOKE ALL ON
  public.whatsapp_templates,
  public.whatsapp_automation_rules,
  public.whatsapp_messages,
  public.commission_agreements,
  public.employee_commission_rules,
  public.commission_reconciliations
FROM anon;

-- Policies (rely on public.vf_is_admin() created in 20261221020000_saas_platform_schema.sql)
DROP POLICY IF EXISTS wa_templates_read ON public.whatsapp_templates;
CREATE POLICY wa_templates_read ON public.whatsapp_templates FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS wa_templates_admin ON public.whatsapp_templates;
CREATE POLICY wa_templates_admin ON public.whatsapp_templates FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS wa_rules_admin ON public.whatsapp_automation_rules;
CREATE POLICY wa_rules_admin ON public.whatsapp_automation_rules FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS wa_messages_read ON public.whatsapp_messages;
CREATE POLICY wa_messages_read ON public.whatsapp_messages FOR SELECT TO authenticated USING (
  public.vf_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = whatsapp_messages.lead_id
      AND l.assigned_to IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
  )
);
DROP POLICY IF EXISTS wa_messages_insert ON public.whatsapp_messages;
CREATE POLICY wa_messages_insert ON public.whatsapp_messages FOR INSERT TO authenticated WITH CHECK (
  public.vf_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = whatsapp_messages.lead_id
      AND l.assigned_to IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
  )
);

DROP POLICY IF EXISTS comm_agreements_admin ON public.commission_agreements;
CREATE POLICY comm_agreements_admin ON public.commission_agreements FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS emp_comm_rules_admin ON public.employee_commission_rules;
CREATE POLICY emp_comm_rules_admin ON public.employee_commission_rules FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS comm_recon_admin ON public.commission_reconciliations;
CREATE POLICY comm_recon_admin ON public.commission_reconciliations FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

NOTIFY pgrst, 'reload schema';
