-- 1.1 — Close cross-tenant takeover via profile self-update.
--
-- The original self-update policy (migration 20260303141106) had a USING clause
-- but NO WITH CHECK, so a normal user could UPDATE their own profile row and set
-- company_id to any other company's UUID. Because every tenant RLS policy resolves
-- the caller's tenant through get_user_company_id() -> profiles.company_id
-- (migration 20260304044613), that single write let an attacker inherit another
-- company's employees, payroll, payslips, attendance, leave and announcements.
--
-- Fix: recreate the self-update policy with a WITH CHECK that forbids changing
-- company_id, and add a trigger as the authoritative guard (unambiguous OLD/NEW
-- comparison, independent of policy snapshot semantics). Super admins keep the
-- ability to (re)assign company_id via their own dedicated policy + role check.

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    -- company_id must equal the currently-committed value (get_user_company_id is
    -- SECURITY DEFINER, so it reads the pre-update row and cannot recurse into RLS)
    AND company_id IS NOT DISTINCT FROM public.get_user_company_id(auth.uid())
  );

-- Authoritative guard: block any company_id change by a non-super_admin, no matter
-- which permissive policy admitted the UPDATE.
CREATE OR REPLACE FUNCTION public.prevent_profile_company_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS DISTINCT FROM OLD.company_id
     AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'Changing company_id is not permitted';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_company_change ON public.profiles;
CREATE TRIGGER trg_prevent_profile_company_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_company_change();
