
-- Create companies table
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  registration_number text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- Update profiles: drop old text company_id, add uuid one
ALTER TABLE public.profiles DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.profiles ADD COLUMN company_id uuid REFERENCES public.companies(id);

-- Add company_id to data tables
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id);
ALTER TABLE public.payroll_runs ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id);
ALTER TABLE public.payslips ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id);

-- Helper function
CREATE OR REPLACE FUNCTION public.get_user_company_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE id = _user_id
$$;

-- RLS for companies
CREATE POLICY "Super admins can manage companies"
  ON public.companies FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Users can view their own company"
  ON public.companies FOR SELECT TO authenticated
  USING (id = get_user_company_id(auth.uid()));

-- Drop old RLS on employees
DROP POLICY IF EXISTS "Users can view their own employees" ON public.employees;
DROP POLICY IF EXISTS "Users can insert their own employees" ON public.employees;
DROP POLICY IF EXISTS "Users can update their own employees" ON public.employees;
DROP POLICY IF EXISTS "Users can delete their own employees" ON public.employees;

CREATE POLICY "Company members can view employees" ON public.employees FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can insert employees" ON public.employees FOR INSERT TO authenticated
  WITH CHECK (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can update employees" ON public.employees FOR UPDATE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can delete employees" ON public.employees FOR DELETE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Drop old RLS on payroll_runs
DROP POLICY IF EXISTS "Users can view their own payroll runs" ON public.payroll_runs;
DROP POLICY IF EXISTS "Users can insert their own payroll runs" ON public.payroll_runs;
DROP POLICY IF EXISTS "Users can update their own payroll runs" ON public.payroll_runs;
DROP POLICY IF EXISTS "Users can delete their own payroll runs" ON public.payroll_runs;

CREATE POLICY "Company members can view payroll runs" ON public.payroll_runs FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can insert payroll runs" ON public.payroll_runs FOR INSERT TO authenticated
  WITH CHECK (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can update payroll runs" ON public.payroll_runs FOR UPDATE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can delete payroll runs" ON public.payroll_runs FOR DELETE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Drop old RLS on payslips
DROP POLICY IF EXISTS "Users can view their own payslips" ON public.payslips;
DROP POLICY IF EXISTS "Users can insert their own payslips" ON public.payslips;
DROP POLICY IF EXISTS "Users can update their own payslips" ON public.payslips;
DROP POLICY IF EXISTS "Users can delete their own payslips" ON public.payslips;

CREATE POLICY "Company members can view payslips" ON public.payslips FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can insert payslips" ON public.payslips FOR INSERT TO authenticated
  WITH CHECK (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can update payslips" ON public.payslips FOR UPDATE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Company members can delete payslips" ON public.payslips FOR DELETE TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Update handle_new_user for super_admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', ''), NEW.email);
  
  IF (SELECT COUNT(*) FROM public.user_roles) = 0 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  END IF;
  
  RETURN NEW;
END;
$$;
