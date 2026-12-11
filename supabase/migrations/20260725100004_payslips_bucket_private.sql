-- 1.4 — Make the payslips storage bucket private and tenant-scoped.
--
-- The bucket (migration 20260303144723) was created public=true with anon SELECT,
-- so payslip PDFs (salary, IC, EPF/SOCSO numbers) were downloadable by anyone who
-- knew/guessed the URL. Its INSERT/UPDATE policies checked only bucket_id, so any
-- authenticated user could upload to or overwrite any other tenant's payslip files.
--
-- Fix: flip the bucket to private and replace the permissive object policies with
-- company-folder-scoped ones (path convention: '<company_id>/<payslip_id>.pdf'),
-- mirroring the pattern already used by the private `backups` bucket
-- (migration 20260304032353). The app switches from public URLs to time-limited
-- signed URLs (frontend change 3.4) — deploy this migration together with that
-- frontend change.

UPDATE storage.buckets SET public = false WHERE id = 'payslips';

DROP POLICY IF EXISTS "Authenticated users can upload payslips" ON storage.objects;
DROP POLICY IF EXISTS "Public read access for payslips" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update payslips" ON storage.objects;

CREATE POLICY "Company can read payslips"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payslips'
    AND (
      (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      OR public.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );

CREATE POLICY "Company can upload payslips"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payslips'
    AND (
      (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      OR public.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );

CREATE POLICY "Company can update payslips"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'payslips'
    AND (
      (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      OR public.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );

CREATE POLICY "Company can delete payslips"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'payslips'
    AND (
      (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
      OR public.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );
