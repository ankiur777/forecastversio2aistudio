-- Vidhata Finance — Cashfree Payment Gateway Schema Extension (Idempotent & Additive)
-- Run AFTER 20261221000000_employee_management_complete.sql and 20261221020000_saas_platform_schema.sql.
-- Reuses existing public.payment_transactions table and adds only missing columns, audit/webhook logs, and strict RLS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Extend existing public.payment_transactions with Cashfree PG fields
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL,
  plan_slug text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'CREATED',
  provider_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS order_id text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS cf_order_id text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS cf_payment_id text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS receipt_number text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS team_member_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS customer_id text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS customer_name text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS customer_email text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS customer_mobile text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS payment_purpose text NOT NULL DEFAULT 'service_fee';
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS base_amount numeric(12,2);
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS tax_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS tax_pct numeric(5,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS billing_cycle text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS payment_method text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS payment_group text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS bank_reference text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS payment_message text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS failure_reason text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'sandbox';
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS payment_timestamp timestamptz;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS webhook_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS webhook_verified_at timestamptz;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS server_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS server_verified_at timestamptz;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refund_id text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refund_amount numeric(12,2);
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refund_status text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refund_arn text;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refunded_at timestamptz;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS refund_details jsonb;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS receipt_issued_at timestamptz;
ALTER TABLE public.payment_transactions ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Normalize any legacy lowercase statuses before applying strict CHECK constraint
UPDATE public.payment_transactions
SET status = upper(status)
WHERE status IN ('created', 'pending', 'success', 'failed', 'cancelled', 'refunded');

UPDATE public.payment_transactions
SET status = 'PENDING'
WHERE status NOT IN ('CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED');

ALTER TABLE public.payment_transactions
  DROP CONSTRAINT IF EXISTS payment_transactions_status_check;

ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_transactions_status_check
  CHECK (status IN ('CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'));

ALTER TABLE public.payment_transactions
  ALTER COLUMN status SET DEFAULT 'CREATED';

ALTER TABLE public.payment_transactions
  DROP CONSTRAINT IF EXISTS payment_transactions_environment_check;

ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_transactions_environment_check
  CHECK (environment IN ('sandbox', 'production'));

-- Unique & lookup indexes (prevents duplicate orders and duplicate transaction IDs)
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_tx_order_id
  ON public.payment_transactions (order_id) WHERE order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_tx_cf_payment_id
  ON public.payment_transactions (cf_payment_id) WHERE cf_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_tx_receipt_number
  ON public.payment_transactions (receipt_number) WHERE receipt_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_tx_user_id ON public.payment_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_agency_id ON public.payment_transactions (agency_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status_date ON public.payment_transactions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_email ON public.payment_transactions (lower(customer_email), created_at DESC);

-- 2. Webhook Event Logs (idempotency & signature verification audit)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text UNIQUE NOT NULL,
  event_type text NOT NULL,
  order_id text,
  cf_payment_id text,
  signature_valid boolean NOT NULL DEFAULT false,
  webhook_timestamp text,
  processed boolean NOT NULL DEFAULT false,
  processing_error text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_order_id
  ON public.payment_webhook_events (order_id, received_at DESC);

-- 3. Immutable Transaction Audit Logs
CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  order_id text NOT NULL,
  event text NOT NULL,
  old_status text,
  new_status text,
  actor text NOT NULL DEFAULT 'system',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_order_id
  ON public.payment_audit_logs (order_id, created_at DESC);

-- 4. Strict Row Level Security (no client-side status tampering; writes via backend service_role only)
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

-- Table grants: zero anon access; authenticated can only SELECT own rows via RLS; service_role handles authoritative writes
REVOKE ALL ON public.payment_transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payment_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_transactions TO service_role;

REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payment_webhook_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_webhook_events TO service_role;

REVOKE ALL ON public.payment_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payment_audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_audit_logs TO service_role;

-- Helper: authenticated user's verified email (SECURITY DEFINER to avoid direct auth.users access)
CREATE OR REPLACE FUNCTION public.vf_current_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT lower(u.email)
  FROM public.app_users u
  WHERE auth.uid() IS NOT NULL
    AND u.auth_user_id = auth.uid()
    AND u.account_status IN ('Active', 'Invited')
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.vf_current_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vf_current_email() TO authenticated;

-- Drop old broad policy on payment_transactions and replace with strict read-only policies for clients/admins
DROP POLICY IF EXISTS "admin_manage_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "admin_select_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "customer_select_own_transactions" ON public.payment_transactions;

CREATE POLICY "admin_select_transactions"
  ON public.payment_transactions FOR SELECT TO authenticated
  USING (public.vf_is_admin());

CREATE POLICY "customer_select_own_transactions"
  ON public.payment_transactions FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL AND (
      user_id = auth.uid()
      OR (team_member_id IS NOT NULL AND team_member_id = public.vf_current_member_id())
      OR (agency_id IS NOT NULL AND agency_id = public.vf_current_agency_id())
      OR (customer_email IS NOT NULL AND lower(customer_email) = public.vf_current_email())
    )
  );

DROP POLICY IF EXISTS "admin_select_webhook_events" ON public.payment_webhook_events;
CREATE POLICY "admin_select_webhook_events"
  ON public.payment_webhook_events FOR SELECT TO authenticated
  USING (public.vf_is_admin());

DROP POLICY IF EXISTS "admin_select_payment_audit" ON public.payment_audit_logs;
CREATE POLICY "admin_select_payment_audit"
  ON public.payment_audit_logs FOR SELECT TO authenticated
  USING (public.vf_is_admin());
