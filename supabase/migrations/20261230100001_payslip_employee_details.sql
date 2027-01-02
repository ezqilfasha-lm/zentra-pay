ALTER TABLE public.payslips ADD COLUMN employee_details jsonb;

CREATE FUNCTION public.fill_payslip_employee_details()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.employee_details IS NOT NULL THEN
    RETURN NEW;
  END IF;

  PERFORM 1 FROM public.payroll_runs
  WHERE id = NEW.payroll_run_id AND status = 'FINALIZED'
  FOR SHARE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT jsonb_build_object(
    'name', e.name,
    'ic_number', e.ic_number,
    'position', e.position,
    'employee_no', e.employee_no,
    'department', e.department,
    'tax_number', e.tax_number,
    'epf_number', e.epf_number,
    'socso_number', e.socso_number,
    'eis_number', e.eis_number,
    'bank_name', e.bank_name,
    'bank_account', e.bank_account
  )
  INTO NEW.employee_details
  FROM public.employees e
  WHERE e.id = NEW.employee_id;

  RETURN NEW;
END;
$$;

CREATE TRIGGER fill_payslip_employee_details
  BEFORE INSERT OR UPDATE OF employee_details ON public.payslips
  FOR EACH ROW EXECUTE FUNCTION public.fill_payslip_employee_details();

CREATE FUNCTION public.refresh_run_employee_details()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.payslips SET employee_details = NULL WHERE payroll_run_id = NEW.id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER refresh_run_employee_details
  AFTER UPDATE OF status ON public.payroll_runs
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.refresh_run_employee_details();

UPDATE public.payslips SET employee_details = NULL;
