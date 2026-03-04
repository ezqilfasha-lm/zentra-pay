
-- Allow unauthenticated users to view company names for the login selector
CREATE POLICY "Anyone can view companies"
  ON public.companies FOR SELECT
  TO anon, authenticated
  USING (true);
