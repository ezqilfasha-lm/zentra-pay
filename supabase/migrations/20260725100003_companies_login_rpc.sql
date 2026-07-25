-- 1.3 — Stop leaking every tenant's full company record to the public.
--
-- The "Anyone can view companies" policy (migration 20260304045940) was
-- FOR SELECT TO anon, authenticated USING (true) — exposing name, registration
-- number and address of every company to unauthenticated visitors, and letting
-- any authenticated user enumerate all tenants (feeding the profile-update attack
-- fixed in 1.1). It existed only to populate the login company selector.
--
-- Fix: drop the blanket policy and expose ONLY (id, name) through a SECURITY
-- DEFINER RPC granted to anon. Authenticated users keep the existing
-- "Users can view their own company" policy; super_admins keep "Super admins can
-- manage companies". So regular users can no longer read other tenants at all.

DROP POLICY IF EXISTS "Anyone can view companies" ON public.companies;

CREATE OR REPLACE FUNCTION public.list_login_companies()
RETURNS TABLE (id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.name FROM public.companies c ORDER BY c.name
$$;

REVOKE ALL ON FUNCTION public.list_login_companies() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_login_companies() TO anon, authenticated;
