
-- Allow super admins to view all profiles
CREATE POLICY "Super admins can view all profiles"
  ON public.profiles FOR SELECT
  USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow super admins to update any profile (e.g. assigning company_id)
CREATE POLICY "Super admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow super admins to manage all roles
CREATE POLICY "Super admins can manage roles"
  ON public.user_roles FOR ALL
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow super admins to manage all module permissions  
CREATE POLICY "Super admins can manage module permissions"
  ON public.module_permissions FOR ALL
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));
