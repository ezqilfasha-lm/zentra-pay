ALTER TABLE public.employees
  ADD COLUMN employee_no text NOT NULL DEFAULT '',
  ADD COLUMN department text NOT NULL DEFAULT '',
  ADD COLUMN bank_name text NOT NULL DEFAULT '',
  ADD COLUMN bank_account text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.restore_user_backup(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF NOT public.is_company_admin(public.get_user_company_id(auth.uid())) THEN
    RAISE EXCEPTION 'Only company admins can restore a backup';
  END IF;

  _result := public.restore_user_backup_unchecked(_payload);

  UPDATE public.employees e SET
    employee_no  = COALESCE(r ->> 'employee_no', ''),
    department   = COALESCE(r ->> 'department', ''),
    bank_name    = COALESCE(r ->> 'bank_name', ''),
    bank_account = COALESCE(r ->> 'bank_account', '')
  FROM jsonb_array_elements(COALESCE(_payload -> 'employees', '[]'::jsonb)) AS r
  WHERE e.id = NULLIF(r ->> 'id', '')::uuid
    AND e.user_id = auth.uid();

  RETURN _result;
END;
$$;
