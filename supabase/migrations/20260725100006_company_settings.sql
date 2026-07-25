-- 1.6 — Per-company statutory & overtime configuration.
--
-- Statutory rate overrides and attendance/overtime settings were stored per-USER
-- on profiles.custom_statutory_rates (payrollStore.ts), but tenancy is per-company.
-- A super_admin switching between companies kept the same profile-level config
-- regardless of the active company. Add a per-company settings store and allow a
-- company's own admins (not just super_admins) to update their company row.

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Previously only super_admins could UPDATE companies. Let a company's admins
-- update their own company (info + settings), scoped to their own tenant.
DROP POLICY IF EXISTS "Company admins can update their company" ON public.companies;
CREATE POLICY "Company admins can update their company"
  ON public.companies FOR UPDATE TO authenticated
  USING (
    id = public.get_user_company_id(auth.uid())
    AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
  )
  WITH CHECK (
    id = public.get_user_company_id(auth.uid())
    AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
  );
