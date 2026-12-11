-- Lindung 24 Jam (SKBBK), effective 1 June 2026: an employee-only PERKESO contribution.
-- Mandatory for foreign workers; Malaysian employees are enrolled unless they opted out.
-- Foreign workers are also outside the Employment Insurance System (Act 800).

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS is_foreign_worker boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS skbbk_opted_out boolean NOT NULL DEFAULT false;

-- Same function as 20261211100001, with the two new columns added to the employees
-- whitelist so a restored backup keeps each employee's contribution status.

CREATE OR REPLACE FUNCTION public.restore_user_backup(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid   uuid := auth.uid();
  _cid   uuid;
  _emp   jsonb := COALESCE(_payload -> 'employees', '[]'::jsonb);
  _runs  jsonb := COALESCE(_payload -> 'payroll_runs', '[]'::jsonb);
  _slips jsonb := COALESCE(_payload -> 'payslips', '[]'::jsonb);
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF jsonb_typeof(_emp) <> 'array'
     OR jsonb_typeof(_runs) <> 'array'
     OR jsonb_typeof(_slips) <> 'array' THEN
    RAISE EXCEPTION 'Invalid backup format: employees, payroll_runs and payslips must be arrays';
  END IF;

  IF jsonb_array_length(_emp) > 5000
     OR jsonb_array_length(_runs) > 5000
     OR jsonb_array_length(_slips) > 20000 THEN
    RAISE EXCEPTION 'Backup too large';
  END IF;

  _cid := public.get_user_company_id(_uid);

  -- Single transaction: delete then re-insert. FK order: payslips -> runs -> employees.
  DELETE FROM public.payslips      WHERE user_id = _uid;
  DELETE FROM public.payroll_runs  WHERE user_id = _uid;
  DELETE FROM public.employees     WHERE user_id = _uid;

  INSERT INTO public.employees (
    id, user_id, company_id, name, email, ic_number, position, tax_number,
    epf_number, socso_number, eis_number, basic_salary, allowances,
    date_joined, status, deleted, is_foreign_worker, skbbk_opted_out,
    custom_pay_items, created_at
  )
  SELECT
    COALESCE(NULLIF(e ->> 'id', '')::uuid, gen_random_uuid()),
    _uid,
    _cid,
    COALESCE(e ->> 'name', ''),
    NULLIF(e ->> 'email', ''),
    COALESCE(e ->> 'ic_number', ''),
    COALESCE(e ->> 'position', ''),
    COALESCE(e ->> 'tax_number', ''),
    COALESCE(e ->> 'epf_number', ''),
    COALESCE(e ->> 'socso_number', ''),
    COALESCE(e ->> 'eis_number', ''),
    COALESCE((e ->> 'basic_salary')::numeric, 0),
    COALESCE((e ->> 'allowances')::numeric, 0),
    NULLIF(e ->> 'date_joined', '')::date,
    COALESCE(NULLIF(e ->> 'status', ''), 'ACTIVE'),
    COALESCE((e ->> 'deleted')::boolean, false),
    COALESCE((e ->> 'is_foreign_worker')::boolean, false),
    COALESCE((e ->> 'skbbk_opted_out')::boolean, false),
    COALESCE(e -> 'custom_pay_items', '[]'::jsonb),
    COALESCE(NULLIF(e ->> 'created_at', '')::timestamptz, now())
  FROM jsonb_array_elements(_emp) AS e;

  INSERT INTO public.payroll_runs (
    id, user_id, company_id, month, year, status, created_at
  )
  SELECT
    COALESCE(NULLIF(r ->> 'id', '')::uuid, gen_random_uuid()),
    _uid,
    _cid,
    COALESCE((r ->> 'month')::int, 0),
    COALESCE((r ->> 'year')::int, 0),
    COALESCE(NULLIF(r ->> 'status', ''), 'DRAFT'),
    COALESCE(NULLIF(r ->> 'created_at', '')::timestamptz, now())
  FROM jsonb_array_elements(_runs) AS r;

  INSERT INTO public.payslips (
    id, user_id, company_id, payroll_run_id, employee_id,
    earnings, deductions, employer_contributions,
    gross_pay, total_deductions, net_pay, created_at
  )
  SELECT
    COALESCE(NULLIF(s ->> 'id', '')::uuid, gen_random_uuid()),
    _uid,
    _cid,
    NULLIF(s ->> 'payroll_run_id', '')::uuid,
    NULLIF(s ->> 'employee_id', '')::uuid,
    COALESCE(s -> 'earnings', '{}'::jsonb),
    COALESCE(s -> 'deductions', '{}'::jsonb),
    COALESCE(s -> 'employer_contributions', '{}'::jsonb),
    COALESCE((s ->> 'gross_pay')::numeric, 0),
    COALESCE((s ->> 'total_deductions')::numeric, 0),
    COALESCE((s ->> 'net_pay')::numeric, 0),
    COALESCE(NULLIF(s ->> 'created_at', '')::timestamptz, now())
  FROM jsonb_array_elements(_slips) AS s;

  -- Optional profile restore: only overwrite fields actually present (no blanking).
  IF _payload ? 'profile' AND jsonb_typeof(_payload -> 'profile') = 'object' THEN
    UPDATE public.profiles SET
      company_name         = COALESCE(_payload -> 'profile' ->> 'company_name', company_name),
      company_registration = COALESCE(_payload -> 'profile' ->> 'company_registration', company_registration),
      company_address      = COALESCE(_payload -> 'profile' ->> 'company_address', company_address),
      name                 = COALESCE(_payload -> 'profile' ->> 'name', name)
    WHERE id = _uid;
  END IF;

  RETURN jsonb_build_object(
    'employees',    jsonb_array_length(_emp),
    'payroll_runs', jsonb_array_length(_runs),
    'payslips',     jsonb_array_length(_slips)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.restore_user_backup(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.restore_user_backup(jsonb) TO authenticated;
