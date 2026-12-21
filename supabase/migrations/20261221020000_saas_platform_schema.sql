-- Vidhata Finance SaaS Platform Schema (Idempotent)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  target_audience text NOT NULL,
  description text,
  monthly_price numeric(12,2),
  annual_price numeric(12,2),
  currency text NOT NULL DEFAULT 'INR',
  gst_pct numeric(5,2) NOT NULL DEFAULT 18,
  trial_days integer NOT NULL DEFAULT 14,
  max_users integer,
  max_branches integer,
  max_leads_monthly integer,
  is_recommended boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 10,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_name text NOT NULL,
  owner_name text NOT NULL,
  owner_email text NOT NULL,
  owner_mobile text,
  business_type text NOT NULL DEFAULT 'DSA Agency',
  city text,
  state text,
  gstin text,
  referral_code text,
  plan_slug text NOT NULL DEFAULT 'professional',
  subscription_status text NOT NULL DEFAULT 'trial'
    CHECK (subscription_status IN ('trial','active','past_due','expired','cancelled')),
  trial_ends_at timestamptz DEFAULT (now() + interval '14 days'),
  onboarding_step integer NOT NULL DEFAULT 1,
  onboarding_completed boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;
ALTER TABLE public.loan_applications ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;
ALTER TABLE public.commission_records ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.public_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_type text NOT NULL CHECK (enquiry_type IN ('contact','demo','support')),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  company_name text,
  team_size text,
  preferred_date date,
  subject text,
  message text,
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New','In Progress','Resolved','Closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  discount_type text NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value numeric(12,2) NOT NULL CHECK (discount_value >= 0),
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','admins','trials')),
  created_by text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL,
  plan_slug text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'pending',
  provider_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.subscription_plans (slug, name, target_audience, description, monthly_price, annual_price, max_users, max_branches, max_leads_monthly, is_recommended, sort_order, features)
VALUES
  ('starter', 'Starter', 'For individual DSAs & small agencies', 'Essential lead tracking, loan applications, documents, and core reporting.', NULL, NULL, 3, 1, 500, false, 10, '["Lead management","Customer management","Loan application tracking","Basic document management","Basic reports","Up to 3 employee accounts"]'::jsonb),
  ('professional', 'Professional', 'For growing DSA agencies', 'Full lender database, commissions, team tracking, connectors, and analytics.', NULL, NULL, 15, 2, 3000, true, 20, '["Everything in Starter","Advanced lead management","Bank & NBFC management","Commission management","Employee & team management","WhatsApp integration (setup required)","Advanced reports","Sub-DSA management","Workflow automation"]'::jsonb),
  ('business', 'Business', 'For established multi-branch agencies', 'Multi-branch control, reconciliation, AI eligibility tools, and role permissions.', NULL, NULL, 50, 10, 15000, false, 30, '["Everything in Professional","Multi-branch management","Advanced analytics & CAC","AI business assistant","Commission reconciliation","Advanced role permissions","Custom workflows","Priority support"]'::jsonb),
  ('enterprise', 'Enterprise', 'For large DSA networks & master DSAs', 'Custom capacity, multi-tenant partner networks, API access, and dedicated onboarding.', NULL, NULL, NULL, NULL, NULL, false, 40, '["Everything in Business","Custom user limits","Multi-tenant partner networks","Advanced API access","Custom integrations","Dedicated onboarding","White-label options where supported","Custom pricing"]'::jsonb)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;

-- Helper functions backed by public.app_users (SECURITY DEFINER because app_users is locked down; avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.vf_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.app_users u
    LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
    WHERE u.auth_user_id = auth.uid()
      AND u.role = 'Super Admin'
      AND u.account_status = 'Active'
      AND coalesce(tm.is_active, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.vf_current_agency_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT tm.agency_id
  FROM public.app_users u
  JOIN public.team_members tm ON tm.id = u.team_member_id
  WHERE auth.uid() IS NOT NULL
    AND u.auth_user_id = auth.uid()
    AND u.account_status IN ('Active', 'Invited')
    AND tm.is_active = true
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.vf_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vf_is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.vf_current_agency_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vf_current_agency_id() TO authenticated;

-- Table grants (row access is enforced by RLS below)
REVOKE ALL ON public.subscription_plans FROM PUBLIC;
GRANT SELECT ON public.subscription_plans TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscription_plans TO authenticated, service_role;

REVOKE ALL ON public.public_enquiries FROM PUBLIC;
GRANT INSERT ON public.public_enquiries TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_enquiries TO authenticated, service_role;

REVOKE ALL ON public.agencies FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agencies TO authenticated, service_role;

REVOKE ALL ON public.coupons FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated, service_role;

REVOKE ALL ON public.platform_announcements FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_announcements TO authenticated, service_role;

REVOKE ALL ON public.payment_transactions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_transactions TO authenticated, service_role;

REVOKE ALL ON public.platform_config FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_config TO authenticated, service_role;

DROP POLICY IF EXISTS "public_read_active_plans" ON public.subscription_plans;
CREATE POLICY "public_read_active_plans" ON public.subscription_plans FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "admin_manage_plans" ON public.subscription_plans;
CREATE POLICY "admin_manage_plans" ON public.subscription_plans FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS "public_insert_enquiries" ON public.public_enquiries;
CREATE POLICY "public_insert_enquiries" ON public.public_enquiries FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "admin_manage_enquiries" ON public.public_enquiries;
CREATE POLICY "admin_manage_enquiries" ON public.public_enquiries FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS "admin_manage_agencies" ON public.agencies;
CREATE POLICY "admin_manage_agencies" ON public.agencies FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());
DROP POLICY IF EXISTS "member_read_own_agency" ON public.agencies;
CREATE POLICY "member_read_own_agency" ON public.agencies FOR SELECT TO authenticated USING (id = public.vf_current_agency_id());
DROP POLICY IF EXISTS "member_update_own_agency" ON public.agencies;
CREATE POLICY "member_update_own_agency" ON public.agencies FOR UPDATE TO authenticated USING (id = public.vf_current_agency_id()) WITH CHECK (id = public.vf_current_agency_id());

DROP POLICY IF EXISTS "admin_manage_coupons" ON public.coupons;
CREATE POLICY "admin_manage_coupons" ON public.coupons FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS "admin_manage_announcements" ON public.platform_announcements;
CREATE POLICY "admin_manage_announcements" ON public.platform_announcements FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());
DROP POLICY IF EXISTS "auth_read_announcements" ON public.platform_announcements;
CREATE POLICY "auth_read_announcements" ON public.platform_announcements FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS "admin_manage_transactions" ON public.payment_transactions;
CREATE POLICY "admin_manage_transactions" ON public.payment_transactions FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

DROP POLICY IF EXISTS "admin_manage_platform_config" ON public.platform_config;
CREATE POLICY "admin_manage_platform_config" ON public.platform_config FOR ALL TO authenticated USING (public.vf_is_admin()) WITH CHECK (public.vf_is_admin());

CREATE OR REPLACE FUNCTION public.vf_register_agency(
  p_agency_name text,
  p_owner_name text,
  p_email text,
  p_mobile text,
  p_password text,
  p_business_type text DEFAULT 'DSA Agency',
  p_referral_code text DEFAULT NULL,
  p_plan_slug text DEFAULT 'professional'
)
RETURNS TABLE(out_agency_id uuid, out_login_id text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_agency_id uuid;
  v_member_id uuid;
  v_auth_uid uuid;
  v_login_id text;
  v_seq integer;
  v_trial_days integer := 14;
BEGIN
  IF btrim(coalesce(p_agency_name, '')) = '' OR btrim(coalesce(p_owner_name, '')) = '' THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'Agency name and owner name are required.'::text; RETURN;
  END IF;
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'Enter a valid email address.'::text; RETURN;
  END IF;
  IF length(coalesce(p_password, '')) < 8 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'Password must be at least 8 characters.'::text; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email)
     OR EXISTS (SELECT 1 FROM public.app_users WHERE lower(email) = v_email)
     OR EXISTS (SELECT 1 FROM public.team_members WHERE lower(email) = v_email) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'An account with this email already exists.'::text; RETURN;
  END IF;

  SELECT coalesce(trial_days, 14) INTO v_trial_days
  FROM public.subscription_plans
  WHERE slug = coalesce(nullif(btrim(p_plan_slug), ''), 'professional')
  LIMIT 1;

  INSERT INTO public.agencies (
    agency_name, owner_name, owner_email, owner_mobile, business_type,
    referral_code, plan_slug, subscription_status, trial_ends_at
  ) VALUES (
    btrim(p_agency_name), btrim(p_owner_name), v_email,
    nullif(btrim(coalesce(p_mobile, '')), ''),
    coalesce(nullif(btrim(coalesce(p_business_type, '')), ''), 'DSA Agency'),
    nullif(btrim(coalesce(p_referral_code, '')), ''),
    coalesce(nullif(btrim(coalesce(p_plan_slug, '')), ''), 'professional'),
    'trial',
    now() + make_interval(days => coalesce(v_trial_days, 14))
  )
  RETURNING id INTO v_agency_id;

  SELECT coalesce(max(substring(employee_id FROM '[0-9]+$')::integer), 0) + 1
  INTO v_seq
  FROM public.team_members
  WHERE employee_id ~ '^VF-AGY-[0-9]+$';

  LOOP
    v_login_id := 'VF-AGY-' || lpad(coalesce(v_seq, 1)::text, 3, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.app_users WHERE login_id = v_login_id)
         AND NOT EXISTS (SELECT 1 FROM public.team_members WHERE login_id = v_login_id OR employee_id = v_login_id);
    v_seq := coalesce(v_seq, 1) + 1;
  END LOOP;

  INSERT INTO public.team_members (
    name, email, phone, role, login_id, employee_id, designation, department, is_active, agency_id
  ) VALUES (
    btrim(p_owner_name), v_email, nullif(btrim(coalesce(p_mobile, '')), ''),
    'Sales Manager', v_login_id, v_login_id, 'Agency Owner', 'Management', true, v_agency_id
  )
  RETURNING id INTO v_member_id;

  v_auth_uid := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', v_auth_uid, 'authenticated', 'authenticated',
    v_email, crypt(p_password, gen_salt('bf', 10)), now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', btrim(p_owner_name), 'login_id', v_login_id, 'agency_id', v_agency_id, 'role', 'Sales Manager'),
    now(), now(), false, false
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), v_auth_uid,
    jsonb_build_object('sub', v_auth_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', v_auth_uid::text, now(), now(), now()
  );

  INSERT INTO public.app_users (
    auth_user_id, team_member_id, login_id, email, role, account_status, must_change_password, created_by
  ) VALUES (
    v_auth_uid, v_member_id, v_login_id, v_email, 'Sales Manager', 'Active', false, 'self_register'
  );

  RETURN QUERY SELECT v_agency_id, v_login_id, NULL::text;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.vf_register_agency(text,text,text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_register_agency(text,text,text,text,text,text,text,text) TO anon, authenticated;
