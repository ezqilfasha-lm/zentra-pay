ALTER TABLE public.employees
  ADD COLUMN employee_no text NOT NULL DEFAULT '',
  ADD COLUMN department text NOT NULL DEFAULT '',
  ADD COLUMN bank_name text NOT NULL DEFAULT '',
  ADD COLUMN bank_account text NOT NULL DEFAULT '';
