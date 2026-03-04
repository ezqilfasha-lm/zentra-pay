-- Drop the old unique constraint on (user_id, month, year)
ALTER TABLE public.payroll_runs DROP CONSTRAINT IF EXISTS payroll_runs_user_id_month_year_key;

-- Add new unique constraint on (company_id, month, year) for multi-tenancy
ALTER TABLE public.payroll_runs ADD CONSTRAINT payroll_runs_company_id_month_year_key UNIQUE (company_id, month, year);