CREATE FUNCTION public.is_company_admin(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'super_admin'::app_role)
      OR COALESCE(
           public.has_role(auth.uid(), 'admin'::app_role)
           AND _company_id = public.get_user_company_id(auth.uid()),
           false
         )
$$;

CREATE FUNCTION public.can_administer_user(_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'super_admin'::app_role)
      OR (
           public.is_company_admin(public.get_user_company_id(_target_user_id))
           AND NOT public.has_role(_target_user_id, 'super_admin'::app_role)
         )
$$;

CREATE FUNCTION public.is_own_employee_record(_employee_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.employees e
    JOIN auth.users u ON lower(u.email) = lower(e.email)
    WHERE e.id = _employee_id
      AND u.id = auth.uid()
      AND u.email_confirmed_at IS NOT NULL
      AND e.company_id = public.get_user_company_id(u.id)
  )
$$;

REVOKE ALL ON FUNCTION public.is_company_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_administer_user(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_own_employee_record(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_company_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_administer_user(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_own_employee_record(uuid) TO authenticated, service_role;

DROP POLICY "Company members can view employees" ON public.employees;
DROP POLICY "Company members can insert employees" ON public.employees;
DROP POLICY "Company members can update employees" ON public.employees;
DROP POLICY "Company members can delete employees" ON public.employees;

CREATE POLICY "Admins can manage company employees" ON public.employees
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));
CREATE POLICY "Employees can view their own record" ON public.employees
  FOR SELECT TO authenticated
  USING (public.is_own_employee_record(id));

DROP POLICY "Company members can view payroll runs" ON public.payroll_runs;
DROP POLICY "Company members can insert payroll runs" ON public.payroll_runs;
DROP POLICY "Company members can update payroll runs" ON public.payroll_runs;
DROP POLICY "Company members can delete payroll runs" ON public.payroll_runs;

CREATE POLICY "Admins can manage company payroll runs" ON public.payroll_runs
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));
CREATE POLICY "Company members can view finalized payroll runs" ON public.payroll_runs
  FOR SELECT TO authenticated
  USING (status = 'FINALIZED' AND company_id = public.get_user_company_id(auth.uid()));

DROP POLICY "Company members can view payslips" ON public.payslips;
DROP POLICY "Company members can insert payslips" ON public.payslips;
DROP POLICY "Company members can update payslips" ON public.payslips;
DROP POLICY "Company members can delete payslips" ON public.payslips;

CREATE POLICY "Admins can manage company payslips" ON public.payslips
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));
CREATE POLICY "Employees can view their own finalized payslips" ON public.payslips
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_user_company_id(auth.uid())
    AND public.is_own_employee_record(employee_id)
    AND EXISTS (
      SELECT 1 FROM public.payroll_runs r
      WHERE r.id = payroll_run_id AND r.status = 'FINALIZED'
    )
  );

DROP POLICY "Company members can view attendance" ON public.attendance_logs;
DROP POLICY "Company members can insert attendance" ON public.attendance_logs;
DROP POLICY "Admins can update attendance" ON public.attendance_logs;
DROP POLICY "Admins can delete attendance" ON public.attendance_logs;

CREATE POLICY "Admins can manage company attendance" ON public.attendance_logs
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));
CREATE POLICY "Employees can view their own attendance" ON public.attendance_logs
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_user_company_id(auth.uid())
    AND public.is_own_employee_record(employee_id)
  );
CREATE POLICY "Employees can clock themselves in" ON public.attendance_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND company_id = public.get_user_company_id(auth.uid())
    AND public.is_own_employee_record(employee_id)
    AND clock_out IS NULL
    AND COALESCE(total_hours, 0) = 0
  );

DROP POLICY "Company members can view leave requests" ON public.leave_requests;
DROP POLICY "Company members can insert leave requests" ON public.leave_requests;
DROP POLICY "Admins can update leave requests" ON public.leave_requests;
DROP POLICY "Admins can delete leave requests" ON public.leave_requests;

CREATE POLICY "Admins can manage company leave requests" ON public.leave_requests
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));
CREATE POLICY "Employees can view their own leave requests" ON public.leave_requests
  FOR SELECT TO authenticated
  USING (
    company_id = public.get_user_company_id(auth.uid())
    AND public.is_own_employee_record(employee_id)
  );
CREATE POLICY "Employees can request their own leave" ON public.leave_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND company_id = public.get_user_company_id(auth.uid())
    AND public.is_own_employee_record(employee_id)
    AND status = 'pending'
    AND approved_by IS NULL
  );

DROP POLICY "Admins can insert announcements" ON public.announcements;
DROP POLICY "Admins can update announcements" ON public.announcements;
DROP POLICY "Admins can delete announcements" ON public.announcements;

CREATE POLICY "Admins can manage company announcements" ON public.announcements
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));

DROP POLICY "Admins can insert custom roles" ON public.custom_roles;
DROP POLICY "Admins can update custom roles" ON public.custom_roles;
DROP POLICY "Admins can delete custom roles" ON public.custom_roles;

CREATE POLICY "Admins can manage company custom roles" ON public.custom_roles
  FOR ALL TO authenticated
  USING (public.is_company_admin(company_id))
  WITH CHECK (public.is_company_admin(company_id));

DROP POLICY "Admins can view all module permissions" ON public.module_permissions;
DROP POLICY "Admins can insert module permissions" ON public.module_permissions;
DROP POLICY "Admins can update module permissions" ON public.module_permissions;
DROP POLICY "Admins can delete module permissions" ON public.module_permissions;

CREATE POLICY "Admins can manage company module permissions" ON public.module_permissions
  FOR ALL TO authenticated
  USING (public.can_administer_user(user_id))
  WITH CHECK (public.can_administer_user(user_id));

DROP POLICY "Admins can view all roles" ON public.user_roles;
DROP POLICY "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Admins can manage company roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.can_administer_user(user_id) AND role <> 'super_admin'::app_role)
  WITH CHECK (public.can_administer_user(user_id) AND role <> 'super_admin'::app_role);

DROP POLICY "Admins can view all profiles" ON public.profiles;
DROP POLICY "Users can insert their own profile" ON public.profiles;

CREATE POLICY "Admins can view company profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.is_company_admin(company_id));
CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id AND company_id IS NULL);

DROP POLICY "Company can read payslips" ON storage.objects;
DROP POLICY "Company can upload payslips" ON storage.objects;
DROP POLICY "Company can update payslips" ON storage.objects;
DROP POLICY "Company can delete payslips" ON storage.objects;

CREATE POLICY "Admins can manage company payslip files" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'payslips'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR (
        public.has_role(auth.uid(), 'admin'::app_role)
        AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      )
    )
  )
  WITH CHECK (
    bucket_id = 'payslips'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR (
        public.has_role(auth.uid(), 'admin'::app_role)
        AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      )
    )
  );
CREATE POLICY "Employees can read their own payslip files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'payslips'
    AND EXISTS (
      SELECT 1 FROM public.payslips p
      WHERE name = p.company_id::text || '/' || p.id::text || '.pdf'
    )
  );

ALTER FUNCTION public.restore_user_backup(jsonb) RENAME TO restore_user_backup_unchecked;
REVOKE ALL ON FUNCTION public.restore_user_backup_unchecked(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.restore_user_backup(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_company_admin(public.get_user_company_id(auth.uid())) THEN
    RAISE EXCEPTION 'Only company admins can restore a backup';
  END IF;
  RETURN public.restore_user_backup_unchecked(_payload);
END;
$$;

REVOKE ALL ON FUNCTION public.restore_user_backup(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_user_backup(jsonb) TO authenticated;
