-- 1.5 — Role-gate write access on attendance_logs and leave_requests.
--
-- Both tables (migration 20260309033552) allowed ALL four verbs to any company
-- member via `company_id = get_user_company_id(auth.uid())`, with no role check.
-- So a plain 'user' could update/delete any attendance row or self-approve their
-- own leave by setting status/approved_by.
--
-- Fix: keep SELECT and INSERT company-scoped (so self-service leave submission and
-- attendance entry still work), but restrict UPDATE and DELETE (approvals, edits,
-- deletions) to admin/super_admin.
--
-- Residual gap (documented follow-up): there is no link from an auth user to their
-- own employee row, so RLS cannot yet enforce "a user may only INSERT rows for
-- their own employee record". INSERT remains company-scoped until that link exists.

-- attendance_logs
DROP POLICY IF EXISTS "Company members can update attendance" ON public.attendance_logs;
DROP POLICY IF EXISTS "Company members can delete attendance" ON public.attendance_logs;

CREATE POLICY "Admins can update attendance" ON public.attendance_logs
  FOR UPDATE TO authenticated
  USING (
    (
      company_id = public.get_user_company_id(auth.uid())
      AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR public.has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Admins can delete attendance" ON public.attendance_logs
  FOR DELETE TO authenticated
  USING (
    (
      company_id = public.get_user_company_id(auth.uid())
      AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR public.has_role(auth.uid(), 'super_admin'::app_role)
  );

-- leave_requests
DROP POLICY IF EXISTS "Company members can update leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "Company members can delete leave requests" ON public.leave_requests;

CREATE POLICY "Admins can update leave requests" ON public.leave_requests
  FOR UPDATE TO authenticated
  USING (
    (
      company_id = public.get_user_company_id(auth.uid())
      AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR public.has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Admins can delete leave requests" ON public.leave_requests
  FOR DELETE TO authenticated
  USING (
    (
      company_id = public.get_user_company_id(auth.uid())
      AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR public.has_role(auth.uid(), 'super_admin'::app_role)
  );
