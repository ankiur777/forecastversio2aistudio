/*
# Vidhata Finance — Feature 4: Automatic Lead Capture & Distribution
Idempotent, backward-compatible migration reusing public.leads, team_members,
follow_up_reminders, crm_activity_logs, whatsapp_templates, and audit_logs.
*/

-- ============ 1. Campaign & Source Attribution Columns on public.leads ============
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS normalized_mobile text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS capture_channel text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS campaign_name text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS campaign_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS ad_set_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS ad_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS external_lead_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS external_page_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS external_form_id text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS landing_page text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS utm_source text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS utm_medium text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS utm_campaign text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS consent_given boolean NOT NULL DEFAULT false;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS consent_timestamp timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS duplicate_review_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS last_enquiry_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS enquiry_count integer NOT NULL DEFAULT 1;

-- Backfill normalized_mobile for existing leads (last 10 digits)
UPDATE public.leads
SET normalized_mobile = right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 10)
WHERE normalized_mobile IS NULL AND mobile IS NOT NULL AND length(regexp_replace(mobile, '\D', '', 'g')) >= 10;

CREATE INDEX IF NOT EXISTS idx_leads_norm_mobile ON public.leads(normalized_mobile);
CREATE INDEX IF NOT EXISTS idx_leads_lower_email ON public.leads(lower(email));
CREATE INDEX IF NOT EXISTS idx_leads_capture_channel ON public.leads(capture_channel, created_at DESC);

-- ============ 2. Lead Source Integrations (service_role only for secrets) ============
CREATE TABLE IF NOT EXISTS public.lead_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE CHECK (provider IN ('website', 'meta', 'google', 'whatsapp', 'landing_page', 'partner')),
  display_name text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected', 'disconnected', 'error')),
  access_token_enc text,
  webhook_verify_token_enc text,
  app_secret_enc text,
  api_key_hash text,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_sync_at timestamptz,
  last_lead_at timestamptz,
  last_error text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.lead_integrations (provider, display_name, is_enabled, status) VALUES
  ('website', 'Website Enquiry Forms', true, 'connected'),
  ('meta', 'Meta Lead Ads (Facebook & Instagram)', false, 'disconnected'),
  ('google', 'Google Ads Lead Forms', false, 'disconnected'),
  ('whatsapp', 'WhatsApp Business Enquiries', false, 'disconnected'),
  ('landing_page', 'Landing Pages & Campaign Forms', true, 'connected'),
  ('partner', 'External Partner / DSA Webhook API', false, 'disconnected')
ON CONFLICT (provider) DO NOTHING;

-- ============ 3. Lead Form Field Mappings (Meta / Google / Landing / Partner) ============
CREATE TABLE IF NOT EXISTS public.lead_form_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('website', 'meta', 'google', 'whatsapp', 'landing_page', 'partner')),
  page_id text,
  page_name text,
  form_id text NOT NULL,
  form_name text,
  default_loan_category text,
  default_lead_source text,
  field_map jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_enabled boolean NOT NULL DEFAULT true,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, form_id)
);

-- ============ 4. Automatic Assignment Rules & History ============
CREATE TABLE IF NOT EXISTS public.lead_assignment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  priority integer NOT NULL DEFAULT 100,
  strategy text NOT NULL DEFAULT 'round_robin' CHECK (strategy IN ('round_robin', 'employee', 'team')),
  match_city text,
  match_loan_category text,
  match_lead_source text,
  team_member_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  team_name text,
  last_assigned_index integer NOT NULL DEFAULT -1,
  create_followup_task boolean NOT NULL DEFAULT true,
  send_whatsapp_welcome boolean NOT NULL DEFAULT false,
  sla_uncontacted_hours integer NOT NULL DEFAULT 2,
  manager_escalation_hours integer NOT NULL DEFAULT 24,
  is_active boolean NOT NULL DEFAULT true,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.lead_assignment_rules(id) ON DELETE SET NULL,
  from_employee_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  to_employee_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  assigned_reason text,
  assigned_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_assign_hist_lead ON public.lead_assignment_history(lead_id, created_at DESC);

-- ============ 5. Repeat / Duplicate Enquiry History Attached to Existing Leads ============
CREATE TABLE IF NOT EXISTS public.lead_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  source_provider text NOT NULL,
  lead_source text,
  match_type text NOT NULL CHECK (match_type IN ('new', 'exact_mobile', 'email_uncertain')),
  needs_manual_review boolean NOT NULL DEFAULT false,
  campaign_name text,
  campaign_id text,
  ad_set_id text,
  ad_id text,
  external_lead_id text,
  external_form_id text,
  landing_page text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  loan_category text,
  required_loan_amount numeric(16,2),
  notes text,
  raw_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_enquiries_lead ON public.lead_enquiries(lead_id, created_at DESC);

-- ============ 6. Webhook Event Logs & Idempotency Table ============
CREATE TABLE IF NOT EXISTS public.lead_capture_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  idempotency_key text UNIQUE,
  external_lead_id text,
  event_type text NOT NULL DEFAULT 'lead_submitted',
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'created', 'duplicate', 'flagged_review', 'failed', 'spam_blocked')),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  retry_count integer NOT NULL DEFAULT 0,
  ip_hash text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_capture_events_status ON public.lead_capture_events(provider, status, created_at DESC);

-- ============ 7. Internal Lead / SLA Notifications ============
CREATE TABLE IF NOT EXISTS public.lead_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  recipient_employee_id uuid REFERENCES public.team_members(id) ON DELETE CASCADE,
  recipient_role text NOT NULL DEFAULT 'employee' CHECK (recipient_role IN ('employee', 'manager', 'admin')),
  notification_type text NOT NULL CHECK (notification_type IN ('new_lead', 'reassigned', 'no_followup', 'uncontacted_escalation', 'duplicate_review')),
  dedupe_key text UNIQUE,
  title text NOT NULL,
  message text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_notif_recipient ON public.lead_notifications(recipient_employee_id, is_read, created_at DESC);

-- ============ 8. Strict Row-Level Security & Privileges ============
ALTER TABLE public.lead_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_form_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignment_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_capture_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_notifications ENABLE ROW LEVEL SECURITY;

-- Secrets table: service_role ONLY
REVOKE ALL ON public.lead_integrations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.lead_integrations TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.lead_form_mappings,
  public.lead_assignment_rules,
  public.lead_assignment_history,
  public.lead_enquiries,
  public.lead_capture_events,
  public.lead_notifications
TO authenticated, service_role;

REVOKE ALL ON
  public.lead_form_mappings,
  public.lead_assignment_rules,
  public.lead_assignment_history,
  public.lead_enquiries,
  public.lead_capture_events,
  public.lead_notifications
FROM anon;

DROP POLICY IF EXISTS lead_form_mappings_admin ON public.lead_form_mappings;
CREATE POLICY lead_form_mappings_admin ON public.lead_form_mappings FOR ALL TO authenticated
  USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS lead_assign_rules_admin ON public.lead_assignment_rules;
CREATE POLICY lead_assign_rules_admin ON public.lead_assignment_rules FOR ALL TO authenticated
  USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS lead_assign_hist_read ON public.lead_assignment_history;
CREATE POLICY lead_assign_hist_read ON public.lead_assignment_history FOR SELECT TO authenticated USING (
  public.vf_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = lead_assignment_history.lead_id
      AND l.assigned_to IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
  )
);
DROP POLICY IF EXISTS lead_assign_hist_admin_write ON public.lead_assignment_history;
CREATE POLICY lead_assign_hist_admin_write ON public.lead_assignment_history FOR INSERT TO authenticated
  WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS lead_enquiries_read ON public.lead_enquiries;
CREATE POLICY lead_enquiries_read ON public.lead_enquiries FOR SELECT TO authenticated USING (
  public.vf_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = lead_enquiries.lead_id
      AND l.assigned_to IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
  )
);

DROP POLICY IF EXISTS lead_capture_events_admin ON public.lead_capture_events;
CREATE POLICY lead_capture_events_admin ON public.lead_capture_events FOR ALL TO authenticated
  USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS lead_notif_read ON public.lead_notifications;
CREATE POLICY lead_notif_read ON public.lead_notifications FOR SELECT TO authenticated USING (
  public.vf_is_admin()
  OR recipient_employee_id IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
);
DROP POLICY IF EXISTS lead_notif_update ON public.lead_notifications;
CREATE POLICY lead_notif_update ON public.lead_notifications FOR UPDATE TO authenticated USING (
  public.vf_is_admin()
  OR recipient_employee_id IN (SELECT tm.id FROM public.team_members tm WHERE lower(tm.email) = public.vf_current_email())
);

NOTIFY pgrst, 'reload schema';
