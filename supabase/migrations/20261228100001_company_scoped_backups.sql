ALTER TABLE public.backups
  ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

DROP POLICY "Users can view their own backups" ON public.backups;
DROP POLICY "Users can insert their own backups" ON public.backups;
DROP POLICY "Users can delete their own backups" ON public.backups;

CREATE POLICY "Admins can view company backups" ON public.backups
  FOR SELECT TO authenticated
  USING (
    CASE WHEN company_id IS NULL THEN user_id = auth.uid()
         ELSE public.is_company_admin(company_id) END
  );
CREATE POLICY "Admins can delete company backups" ON public.backups
  FOR DELETE TO authenticated
  USING (
    CASE WHEN company_id IS NULL THEN user_id = auth.uid()
         ELSE public.is_company_admin(company_id) END
  );

CREATE POLICY "Admins can read company backup files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'backups'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR (
        public.has_role(auth.uid(), 'admin'::app_role)
        AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      )
    )
  );
CREATE POLICY "Admins can delete company backup files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'backups'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR (
        public.has_role(auth.uid(), 'admin'::app_role)
        AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      )
    )
  );

CREATE FUNCTION public.export_company_backup(_company_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _backup jsonb;
BEGIN
  IF NOT public.is_company_admin(_company_id) THEN
    RAISE EXCEPTION 'Only company admins can create a backup';
  END IF;

  SELECT jsonb_build_object(
    'exported_at', now(),
    'company_id', c.id,
    'company_name', c.name,
    'employees', COALESCE((
      SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at, e.id)
      FROM public.employees e WHERE e.company_id = c.id), '[]'::jsonb),
    'payroll_runs', COALESCE((
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at, r.id)
      FROM public.payroll_runs r WHERE r.company_id = c.id), '[]'::jsonb),
    'payslips', COALESCE((
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at, p.id)
      FROM public.payslips p WHERE p.company_id = c.id), '[]'::jsonb)
  )
  INTO _backup
  FROM public.companies c
  WHERE c.id = _company_id;

  IF _backup IS NULL THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  RETURN _backup;
END;
$$;

CREATE FUNCTION public.restore_company_rows(_table text, _company_id uuid, _rows jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _columns text;
  _updates text;
  _written bigint;
BEGIN
  IF jsonb_array_length(_rows) = 0 THEN
    RETURN;
  END IF;

  SELECT string_agg(format('%I', a.attname), ', '),
         string_agg(format('%1$I = EXCLUDED.%1$I', a.attname), ', ')
           FILTER (WHERE a.attname NOT IN ('id', 'company_id', 'user_id'))
  INTO _columns, _updates
  FROM pg_attribute a
  WHERE a.attrelid = format('public.%I', _table)::regclass
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND EXISTS (SELECT 1 FROM jsonb_array_elements(_rows) AS r WHERE r ? a.attname);

  EXECUTE format(
    'INSERT INTO public.%1$I AS t (%2$s)
     SELECT %2$s FROM jsonb_populate_recordset(NULL::public.%1$I, $1)
     ON CONFLICT (id) DO UPDATE SET %3$s WHERE t.company_id = $2',
    _table, _columns, _updates)
  USING _rows, _company_id;
  GET DIAGNOSTICS _written = ROW_COUNT;

  IF _written <> jsonb_array_length(_rows) THEN
    RAISE EXCEPTION 'This backup contains records that belong to another company';
  END IF;
END;
$$;

CREATE FUNCTION public.restore_company_backup(_company_id uuid, _payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _emp   jsonb := _payload -> 'employees';
  _runs  jsonb := _payload -> 'payroll_runs';
  _slips jsonb := _payload -> 'payslips';
  _owner jsonb := jsonb_build_object('user_id', auth.uid());
BEGIN
  IF NOT public.is_company_admin(_company_id) THEN
    RAISE EXCEPTION 'Only company admins can restore a backup';
  END IF;

  IF jsonb_typeof(_emp) IS DISTINCT FROM 'array'
     OR jsonb_typeof(_runs) IS DISTINCT FROM 'array'
     OR jsonb_typeof(_slips) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid backup format: employees, payroll_runs and payslips must be arrays';
  END IF;

  IF jsonb_array_length(_emp) > 5000
     OR jsonb_array_length(_runs) > 5000
     OR jsonb_array_length(_slips) > 20000 THEN
    RAISE EXCEPTION 'Backup too large';
  END IF;

  IF _payload ->> 'company_id' IS NULL THEN
    RAISE EXCEPTION 'This backup is too old to restore: it does not say which company it belongs to and may be incomplete';
  END IF;

  IF _payload ->> 'company_id' <> _company_id::text THEN
    RAISE EXCEPTION 'This backup belongs to another company';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_emp || _runs || _slips) AS r
    WHERE r ->> 'id' IS NULL OR r ->> 'company_id' IS DISTINCT FROM _company_id::text
  ) THEN
    RAISE EXCEPTION 'This backup contains records that belong to another company';
  END IF;

  PERFORM 1 FROM public.companies WHERE id = _company_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.payslips p JOIN public.payroll_runs r ON r.id = p.payroll_run_id
    WHERE r.company_id = _company_id AND p.company_id IS DISTINCT FROM _company_id
    UNION ALL
    SELECT 1 FROM public.payslips p JOIN public.employees e ON e.id = p.employee_id
    WHERE e.company_id = _company_id AND p.company_id IS DISTINCT FROM _company_id
    UNION ALL
    SELECT 1 FROM public.attendance_logs a JOIN public.employees e ON e.id = a.employee_id
    WHERE e.company_id = _company_id AND a.company_id <> _company_id
    UNION ALL
    SELECT 1 FROM public.leave_requests l JOIN public.employees e ON e.id = l.employee_id
    WHERE e.company_id = _company_id AND l.company_id <> _company_id
  ) THEN
    RAISE EXCEPTION 'Restore stopped: another company has records linked to this company';
  END IF;

  SELECT COALESCE(jsonb_agg(r || _owner || jsonb_build_object('custom_role_id', (
           SELECT c.id FROM public.custom_roles c
           WHERE c.id::text = r ->> 'custom_role_id' AND c.company_id = _company_id
         ))), '[]'::jsonb)
  INTO _emp FROM jsonb_array_elements(_emp) AS r;
  SELECT COALESCE(jsonb_agg(r || _owner), '[]'::jsonb) INTO _runs FROM jsonb_array_elements(_runs) AS r;
  SELECT COALESCE(jsonb_agg(r || _owner), '[]'::jsonb) INTO _slips FROM jsonb_array_elements(_slips) AS r;

  DELETE FROM public.payslips WHERE company_id = _company_id;
  DELETE FROM public.payroll_runs WHERE company_id = _company_id;
  DELETE FROM public.employees
  WHERE company_id = _company_id
    AND id NOT IN (SELECT (r ->> 'id')::uuid FROM jsonb_array_elements(_emp) AS r);

  PERFORM public.restore_company_rows('employees', _company_id, _emp);
  PERFORM public.restore_company_rows('payroll_runs', _company_id, _runs);
  PERFORM public.restore_company_rows('payslips', _company_id, _slips);

  IF EXISTS (
    SELECT 1 FROM public.payslips p
    JOIN public.employees e ON e.id = p.employee_id
    JOIN public.payroll_runs r ON r.id = p.payroll_run_id
    WHERE p.company_id = _company_id
      AND (e.company_id IS DISTINCT FROM _company_id OR r.company_id IS DISTINCT FROM _company_id)
  ) THEN
    RAISE EXCEPTION 'This backup contains records that belong to another company';
  END IF;

  RETURN jsonb_build_object(
    'employees', jsonb_array_length(_emp),
    'payroll_runs', jsonb_array_length(_runs),
    'payslips', jsonb_array_length(_slips)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.export_company_backup(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.restore_company_backup(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.restore_company_rows(text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_company_backup(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_company_backup(uuid, jsonb) TO authenticated;

DROP FUNCTION public.restore_user_backup(jsonb);
DROP FUNCTION public.restore_user_backup_unchecked(jsonb);
