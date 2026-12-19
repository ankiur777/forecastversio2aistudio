/*
# First-run admin setup without the service-role key

1. Purpose
   The /admin-setup page needs to (a) check whether the Main Admin already
   exists and (b) create it on first run. Both previously relied on the
   service-role key, which is not configured. The check also returned the
   wrong answer because row-level security hides real accounts from the
   public key (it counted only skeleton rows).

2. New Functions (SECURITY DEFINER, locked search_path)
   - `vf_admin_initialized()` — true when at least one real account exists
     (app_users rows linked to an auth identity). This is the first-run lock.
   - `vf_setup_main_admin(p_email, p_password)` — creates the Main Admin
     account ONLY when no real accounts exist yet: auth identity with a
     bcrypt-hashed password (pgcrypto), app_users row (Super Admin, Active,
     login id VF-ADMIN-000, no forced password change) and an audit log entry.
     Returns the login id and an error text ('already-initialized' guard).

3. Security
   - EXECUTE revoked from PUBLIC; granted to anon + authenticated because the
     public setup page calls them. vf_setup_main_admin is harmless after first
     run: the guard makes it always refuse.
   - Password is stored only in the auth provider, bcrypt-hashed.
*/

CREATE OR REPLACE FUNCTION public.vf_admin_initialized()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_users u WHERE u.auth_user_id IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION public.vf_setup_main_admin(
  p_email text,
  p_password text
)
RETURNS TABLE (out_login_id text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email_norm text := lower(btrim(coalesce(p_email, '')));
  v_auth_id uuid;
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
  IF EXISTS (SELECT 1 FROM public.app_users u WHERE lower(u.email) = v_email_norm) THEN
    out_login_id := ''; out_error := 'An account with this email already exists';
    RETURN NEXT; RETURN;
  END IF;

  INSERT INTO auth.users
    (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
     raw_app_meta_data, created_at, updated_at, confirmed_at, is_sso_user, is_anonymous)
  VALUES
    ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
     v_email_norm, crypt(p_password, gen_salt('bf', 10)), now(),
     '{"provider":"email","providers":["email"]}'::jsonb, now(), now(), now(), false, false)
  RETURNING id INTO v_auth_id;

  INSERT INTO public.app_users
    (auth_user_id, team_member_id, login_id, email, role, account_status,
     must_change_password, created_by)
  VALUES
    (v_auth_id, NULL, 'VF-ADMIN-000', v_email_norm, 'Super Admin', 'Active',
     false, 'first-run-setup');

  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id, details)
  VALUES ('VF-ADMIN-000', 'Super Admin Created (first-run setup)', 'app_users', 'VF-ADMIN-000',
          jsonb_build_object('email', v_email_norm, 'login_id', 'VF-ADMIN-000'));

  out_login_id := 'VF-ADMIN-000'; out_error := '';
  RETURN NEXT;
END $$;

REVOKE EXECUTE ON FUNCTION public.vf_admin_initialized() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_admin_initialized() TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_setup_main_admin(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_setup_main_admin(text, text) TO anon, authenticated;
