/*
# Staff account management without the service-role key (attempt 2)

1. Purpose
   Same as the previous attempt: replace vf_login_lookup with an extended
   version (adds employee name). The earlier failure was because an existing
   function's return type cannot change in place; we now drop it first (safe —
   it holds no data) and recreate it.

2. New/Replaced Functions (all SECURITY DEFINER, locked search_path)
   - `vf_login_lookup(p_login_id)` — account + employee name for sign-in.
   - `vf_verify_actor(p_login_id, p_password)` — internal bcrypt password
     check against the auth provider; returns the actor's app_users id.
   - `vf_create_staff_account(...)` — creates employee record + auth identity
     (random temp password, bcrypt) + app_users account (Invited) + one-time
     7-day invitation token; auto login IDs; manager creation restricted to
     Super Admin; returns login id, invitation token, error text.
   - `vf_admin_password_reset(...)` — admin-issued reset with actor password
     verification and role guards.
   - `vf_set_account_status(...)` — activate/suspend/deactivate with ban via
     auth.users.banned_until; team_members.is_active kept in sync.
   - `vf_change_own_password(...)` — self-service, verifies current password.
   - `vf_set_password_from_token(...)` — redeems one-time hashed invitation.
   - `vf_list_accounts(...)` — management-only account list.

3. Security
   - EXECUTE revoked from PUBLIC, granted to anon + authenticated only for the
     functions the server routes call; every privileged call requires the
     acting admin's own password.
   - Passwords live only in the auth provider (bcrypt via pgcrypto).
   - All actions audit-logged.
*/

DROP FUNCTION IF EXISTS public.vf_login_lookup(text);

CREATE OR REPLACE FUNCTION public.vf_login_lookup(p_login_id text)
RETURNS TABLE (
  login_id text,
  email text,
  role text,
  account_status text,
  must_change_password boolean,
  team_member_id uuid,
  auth_user_id uuid,
  name text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT u.login_id, u.email, u.role, u.account_status, u.must_change_password,
         u.team_member_id, u.auth_user_id, tm.name
  FROM public.app_users u
  LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
  WHERE u.login_id = p_login_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.vf_verify_actor(p_login_id text, p_password text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id uuid;
  v_auth_id uuid;
  v_status text;
  v_hash text;
BEGIN
  IF p_login_id IS NULL OR p_password IS NULL OR length(p_password) = 0 THEN
    RETURN NULL;
  END IF;
  SELECT u.id, u.auth_user_id, u.account_status INTO v_id, v_auth_id, v_status
  FROM public.app_users u WHERE u.login_id = p_login_id;
  IF v_id IS NULL OR v_auth_id IS NULL OR v_status NOT IN ('Active', 'Invited') THEN
    RETURN NULL;
  END IF;
  SELECT au.encrypted_password INTO v_hash FROM auth.users au WHERE au.id = v_auth_id;
  IF v_hash IS NULL THEN RETURN NULL; END IF;
  IF crypt(p_password, v_hash) <> v_hash THEN RETURN NULL; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.vf_create_staff_account(
  p_actor_login_id text,
  p_actor_password text,
  p_name text,
  p_email text,
  p_phone text,
  p_role text,
  p_login_id text,
  p_department text,
  p_designation text,
  p_reporting_manager_id uuid,
  p_joined_on date,
  p_monthly_target_amount numeric,
  p_daily_call_target integer,
  p_commission_pct numeric,
  p_employee_id text
)
RETURNS TABLE (out_login_id text, out_invite_token text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor_role text;
  v_email_norm text := lower(btrim(p_email));
  v_new_login text;
  v_member_id uuid;
  v_auth_id uuid;
  v_temp text;
  v_token text;
  v_seq integer;
  v_prefix text;
BEGIN
  IF public.vf_verify_actor(p_actor_login_id, p_actor_password) IS NULL THEN
    out_login_id := ''; out_invite_token := '';
    out_error := 'Your password verification failed. Enter your own account password and try again.';
    RETURN NEXT;
    RETURN;
  END IF;
  SELECT u.role INTO v_actor_role FROM public.app_users u WHERE u.login_id = p_actor_login_id;
  IF v_actor_role NOT IN ('Super Admin', 'Sales Manager') THEN
    out_error := 'Not authorized'; out_login_id := ''; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;
  IF p_role = 'Sales Manager' AND v_actor_role <> 'Super Admin' THEN
    out_error := 'Only the Main Admin can create manager accounts'; out_login_id := ''; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;
  IF p_role NOT IN ('Sales Manager', 'Sales Executive') THEN
    out_error := 'Invalid role'; out_login_id := ''; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;
  IF coalesce(btrim(p_name), '') = '' OR v_email_norm !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    out_error := 'Valid name and email are required'; out_login_id := ''; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;

  IF btrim(coalesce(p_login_id, '')) <> '' THEN
    v_new_login := btrim(p_login_id);
    IF EXISTS (SELECT 1 FROM public.app_users u WHERE u.login_id = v_new_login)
      OR EXISTS (SELECT 1 FROM public.team_members tm WHERE tm.login_id = v_new_login) THEN
      out_error := 'Login ID ' || v_new_login || ' is already taken'; out_login_id := ''; out_invite_token := '';
      RETURN NEXT; RETURN;
    END IF;
  ELSE
    v_prefix := CASE WHEN p_role = 'Sales Manager' THEN 'VF-MGR' ELSE 'VF-SALES' END;
    SELECT count(*) INTO v_seq FROM public.app_users u WHERE u.role = p_role;
    LOOP
      v_new_login := v_prefix || '-' || lpad(coalesce(v_seq, 0)::text, 3, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.app_users u WHERE u.login_id = v_new_login)
           AND NOT EXISTS (SELECT 1 FROM public.team_members tm WHERE tm.login_id = v_new_login);
      v_seq := coalesce(v_seq, 0) + 1;
    END LOOP;
  END IF;

  IF EXISTS (SELECT 1 FROM public.app_users u WHERE lower(u.email) = v_email_norm) THEN
    out_error := 'An account with this email already exists'; out_login_id := ''; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;

  INSERT INTO public.team_members
    (name, email, phone, role, employee_id, login_id, department, designation,
     reporting_manager_id, joined_on, monthly_target_amount, daily_call_target,
     commission_pct, is_active)
  VALUES
    (btrim(p_name), v_email_norm, nullif(btrim(coalesce(p_phone, '')), ''), p_role,
     nullif(btrim(coalesce(p_employee_id, '')), ''), v_new_login,
     nullif(btrim(coalesce(p_department, '')), ''), nullif(btrim(coalesce(p_designation, '')), ''),
     p_reporting_manager_id, p_joined_on,
     coalesce(p_monthly_target_amount, 0), coalesce(p_daily_call_target, 50),
     coalesce(p_commission_pct, 0), true)
  RETURNING id INTO v_member_id;

  v_temp := 'Temp!' || encode(gen_random_bytes(9), 'hex');
  INSERT INTO auth.users
    (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
     raw_app_meta_data, created_at, updated_at, confirmed_at, is_sso_user, is_anonymous)
  VALUES
    ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
     v_email_norm, crypt(v_temp, gen_salt('bf', 10)), now(),
     '{"provider":"email","providers":["email"]}'::jsonb, now(), now(), now(), false, false)
  RETURNING id INTO v_auth_id;

  INSERT INTO public.app_users
    (auth_user_id, team_member_id, login_id, email, role, account_status,
     must_change_password, created_by)
  VALUES
    (v_auth_id, v_member_id, v_new_login, v_email_norm, p_role, 'Invited', true,
     coalesce(p_actor_login_id, 'admin'));

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.account_invitations (user_id, token_hash, expires_at, created_by)
  SELECT u.id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days',
         coalesce(p_actor_login_id, 'admin')
  FROM public.app_users u WHERE u.login_id = v_new_login;

  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id, details)
  VALUES (p_actor_login_id, 'Employee Account Created', 'app_users', v_new_login,
          jsonb_build_object('name', btrim(p_name), 'email', v_email_norm, 'role', p_role, 'login_id', v_new_login));

  out_login_id := v_new_login; out_invite_token := v_token; out_error := '';
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.vf_admin_password_reset(
  p_actor_login_id text,
  p_actor_password text,
  p_target_login_id text
)
RETURNS TABLE (out_invite_token text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor_role text;
  v_target_role text;
  v_target_id uuid;
  v_token text;
BEGIN
  IF public.vf_verify_actor(p_actor_login_id, p_actor_password) IS NULL THEN
    out_error := 'Your password verification failed. Enter your own account password and try again.';
    out_invite_token := ''; RETURN NEXT; RETURN;
  END IF;
  SELECT u.role INTO v_actor_role FROM public.app_users u WHERE u.login_id = p_actor_login_id;
  IF v_actor_role NOT IN ('Super Admin', 'Sales Manager') THEN
    out_error := 'Not authorized'; out_invite_token := ''; RETURN NEXT; RETURN;
  END IF;
  SELECT u.id, u.role INTO v_target_id, v_target_role
  FROM public.app_users u WHERE u.login_id = p_target_login_id;
  IF v_target_id IS NULL THEN
    out_error := 'Account not found'; out_invite_token := ''; RETURN NEXT; RETURN;
  END IF;
  IF v_target_role = 'Super Admin' AND v_actor_role <> 'Super Admin' THEN
    out_error := 'Main Admin accounts cannot be modified by managers'; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;
  IF p_target_login_id = p_actor_login_id THEN
    out_error := 'Use Change Password to change your own password'; out_invite_token := '';
    RETURN NEXT; RETURN;
  END IF;

  UPDATE public.app_users SET must_change_password = true, account_status = 'Invited', updated_at = now()
  WHERE id = v_target_id;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.account_invitations (user_id, token_hash, expires_at, created_by)
  VALUES (v_target_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days',
          coalesce(p_actor_login_id, 'admin'));

  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id)
  VALUES (p_actor_login_id, 'Password Reset (admin)', 'app_users', p_target_login_id);

  out_invite_token := v_token; out_error := '';
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.vf_set_account_status(
  p_actor_login_id text,
  p_actor_password text,
  p_target_login_id text,
  p_action text
)
RETURNS TABLE (out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor_role text;
  v_target_role text;
  v_target_auth_id uuid;
  v_team_member_id uuid;
  v_status text;
BEGIN
  IF public.vf_verify_actor(p_actor_login_id, p_actor_password) IS NULL THEN
    out_error := 'Your password verification failed. Enter your own account password and try again.';
    RETURN NEXT; RETURN;
  END IF;
  SELECT u.role INTO v_actor_role FROM public.app_users u WHERE u.login_id = p_actor_login_id;
  IF v_actor_role NOT IN ('Super Admin', 'Sales Manager') THEN
    out_error := 'Not authorized'; RETURN NEXT; RETURN;
  END IF;
  IF p_action NOT IN ('activate', 'suspend', 'deactivate') THEN
    out_error := 'Unknown action'; RETURN NEXT; RETURN;
  END IF;
  SELECT u.role, u.auth_user_id, u.team_member_id INTO v_target_role, v_target_auth_id, v_team_member_id
  FROM public.app_users u WHERE u.login_id = p_target_login_id;
  IF v_target_role IS NULL THEN
    out_error := 'Account not found'; RETURN NEXT; RETURN;
  END IF;
  IF v_target_role = 'Super Admin' AND v_actor_role <> 'Super Admin' THEN
    out_error := 'Main Admin accounts cannot be modified by managers'; RETURN NEXT; RETURN;
  END IF;
  IF p_target_login_id = p_actor_login_id THEN
    out_error := 'You cannot perform account actions on your own login here';
    RETURN NEXT; RETURN;
  END IF;

  v_status := CASE p_action WHEN 'activate' THEN 'Active' WHEN 'suspend' THEN 'Suspended' ELSE 'Inactive' END;
  UPDATE public.app_users SET account_status = v_status, updated_at = now()
  WHERE login_id = p_target_login_id;

  IF v_target_auth_id IS NOT NULL THEN
    UPDATE auth.users au
    SET banned_until = CASE WHEN p_action = 'activate' THEN NULL ELSE now() + interval '100 years' END,
        updated_at = now()
    WHERE au.id = v_target_auth_id;
  END IF;

  IF p_action = 'deactivate' AND v_team_member_id IS NOT NULL THEN
    UPDATE public.team_members SET is_active = false WHERE id = v_team_member_id;
  END IF;
  IF p_action = 'activate' AND v_team_member_id IS NOT NULL THEN
    UPDATE public.team_members SET is_active = true WHERE id = v_team_member_id;
  END IF;

  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id)
  VALUES (p_actor_login_id, 'Account ' || p_action, 'app_users', p_target_login_id);

  out_error := '';
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.vf_change_own_password(
  p_login_id text,
  p_current_password text,
  p_new_password text
)
RETURNS TABLE (out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_auth_id uuid;
BEGIN
  IF length(coalesce(p_new_password, '')) < 8 THEN
    out_error := 'New password must be at least 8 characters'; RETURN NEXT; RETURN;
  END IF;
  IF public.vf_verify_actor(p_login_id, p_current_password) IS NULL THEN
    out_error := 'Current password is incorrect'; RETURN NEXT; RETURN;
  END IF;
  SELECT u.auth_user_id INTO v_auth_id FROM public.app_users u WHERE u.login_id = p_login_id;
  IF v_auth_id IS NULL THEN
    out_error := 'Account not found'; RETURN NEXT; RETURN;
  END IF;
  UPDATE auth.users au
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)), updated_at = now()
  WHERE au.id = v_auth_id;
  UPDATE public.app_users SET must_change_password = false, updated_at = now() WHERE login_id = p_login_id;
  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id)
  VALUES (p_login_id, 'Password Changed (self)', 'app_users', p_login_id);
  out_error := '';
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.vf_set_password_from_token(
  p_token text,
  p_new_password text
)
RETURNS TABLE (out_login_id text, out_error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_invite_id uuid;
  v_user_id uuid;
  v_auth_id uuid;
  v_login_id text;
  v_used_at timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF length(coalesce(p_new_password, '')) < 8 THEN
    out_error := 'Password must be at least 8 characters'; out_login_id := '';
    RETURN NEXT; RETURN;
  END IF;
  SELECT ai.id, ai.user_id, ai.used_at, ai.expires_at INTO v_invite_id, v_user_id, v_used_at, v_expires_at
  FROM public.account_invitations ai
  WHERE ai.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  IF v_invite_id IS NULL THEN
    out_error := 'This invitation link is not valid.'; out_login_id := '';
    RETURN NEXT; RETURN;
  END IF;
  IF v_used_at IS NOT NULL THEN
    out_error := 'This invitation link has already been used.'; out_login_id := '';
    RETURN NEXT; RETURN;
  END IF;
  IF v_expires_at < now() THEN
    out_error := 'This invitation link has expired. Ask your administrator for a new one.';
    out_login_id := ''; RETURN NEXT; RETURN;
  END IF;
  SELECT u.auth_user_id, u.login_id INTO v_auth_id, v_login_id
  FROM public.app_users u WHERE u.id = v_user_id;
  IF v_auth_id IS NULL THEN
    out_error := 'Account not found for this invitation.'; out_login_id := '';
    RETURN NEXT; RETURN;
  END IF;

  UPDATE auth.users au
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)), updated_at = now()
  WHERE au.id = v_auth_id;
  UPDATE public.app_users SET account_status = 'Active', must_change_password = false, updated_at = now()
  WHERE id = v_user_id;
  UPDATE public.account_invitations SET used_at = now() WHERE id = v_invite_id;
  INSERT INTO public.audit_logs (actor_login_id, action, entity, entity_id)
  VALUES (v_login_id, 'Password Set via Invitation', 'app_users', v_login_id);
  out_login_id := v_login_id; out_error := '';
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.vf_list_accounts(
  p_actor_login_id text,
  p_actor_password text
)
RETURNS TABLE (
  out_id uuid,
  out_auth_user_id uuid,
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
SET search_path = public, extensions
AS $$
BEGIN
  IF public.vf_verify_actor(p_actor_login_id, p_actor_password) IS NULL THEN
    RAISE EXCEPTION 'Not authorized: password verification failed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.app_users u
    WHERE u.login_id = p_actor_login_id AND u.role IN ('Super Admin', 'Sales Manager')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY
  SELECT u.id, u.auth_user_id, u.login_id, u.email, u.role, u.account_status,
         u.must_change_password, u.last_login_at, u.created_at, u.team_member_id,
         tm.name, tm.employee_id, tm.phone, tm.department, tm.designation,
         tm.is_active, tm.monthly_target_amount, tm.daily_call_target,
         tm.reporting_manager_id, tm.joined_on, tm.commission_pct
  FROM public.app_users u
  LEFT JOIN public.team_members tm ON tm.id = u.team_member_id
  ORDER BY u.created_at DESC;
END $$;

REVOKE EXECUTE ON FUNCTION public.vf_login_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_login_lookup(text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_verify_actor(text, text) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_create_staff_account(text, text, text, text, text, text, text, text, text, uuid, date, numeric, integer, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_create_staff_account(text, text, text, text, text, text, text, text, text, uuid, date, numeric, integer, numeric, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_admin_password_reset(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_admin_password_reset(text, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_set_account_status(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_set_account_status(text, text, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_change_own_password(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_change_own_password(text, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_set_password_from_token(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_set_password_from_token(text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.vf_list_accounts(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_list_accounts(text, text) TO anon, authenticated;
