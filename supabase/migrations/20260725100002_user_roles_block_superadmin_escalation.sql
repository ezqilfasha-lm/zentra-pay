-- 1.2 — Block admin -> super_admin privilege escalation.
--
-- The "Admins can manage roles" policy (migration 20260303141106) was
-- FOR ALL USING (has_role(admin)) with NO WITH CHECK. For INSERT/UPDATE, Postgres
-- defaults WITH CHECK to the USING expression, which only tests that the CALLER is
-- an admin — not what row is being written. So any admin could insert
-- (user_id = self, role = 'super_admin') and escalate to super_admin, then bypass
-- all tenant isolation. An admin could also strip a super_admin's role row.
--
-- Fix: recreate the policy so admins can manage only non-super_admin rows
-- (USING excludes super_admin rows from UPDATE/DELETE; WITH CHECK forbids writing
-- a super_admin row). The separate "Super admins can manage roles" policy
-- (migration 20260304050058) is unchanged, so super_admins retain full control.

DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Admins can manage roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'super_admin'::app_role
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'super_admin'::app_role
  );
