/*
# Add secure login lookup function

1. Purpose
   Lets the sign-in process resolve an employee account by Login ID without
   requiring the service-role key. The function is SECURITY DEFINER so it can
   read app_users rows that normal requests cannot see (app_users rows with a
   real linked login are hidden from direct reads).

2. New Function
   - `vf_login_lookup(p_login_id text)` returns at most one row:
     login_id, email, role, account_status, must_change_password,
     team_member_id, auth_user_id.

3. Security
   - SECURITY DEFINER with a locked search_path (required by the security
     linter).
   - EXECUTE granted to anon and authenticated (needed for sign-in); the
     function only exposes non-secret account metadata — never password
     material, which lives solely in the auth provider.
*/

CREATE OR REPLACE FUNCTION public.vf_login_lookup(p_login_id text)
RETURNS TABLE (
  login_id text,
  email text,
  role text,
  account_status text,
  must_change_password boolean,
  team_member_id uuid,
  auth_user_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.login_id, u.email, u.role, u.account_status, u.must_change_password, u.team_member_id, u.auth_user_id
  FROM public.app_users u
  WHERE u.login_id = p_login_id
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.vf_login_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vf_login_lookup(text) TO anon, authenticated;
