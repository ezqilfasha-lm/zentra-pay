
CREATE TABLE public.module_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  module text NOT NULL,
  has_access boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id, module)
);

ALTER TABLE public.module_permissions ENABLE ROW LEVEL SECURITY;

-- Admins can view all permissions
CREATE POLICY "Admins can view all module permissions"
ON public.module_permissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Users can view their own permissions
CREATE POLICY "Users can view own module permissions"
ON public.module_permissions
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Admins can insert permissions
CREATE POLICY "Admins can insert module permissions"
ON public.module_permissions
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Admins can update permissions
CREATE POLICY "Admins can update module permissions"
ON public.module_permissions
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Admins can delete permissions
CREATE POLICY "Admins can delete module permissions"
ON public.module_permissions
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
