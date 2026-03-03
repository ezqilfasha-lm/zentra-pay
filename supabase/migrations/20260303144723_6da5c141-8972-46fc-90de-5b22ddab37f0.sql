-- Create a public storage bucket for payslip PDFs
INSERT INTO storage.buckets (id, name, public) VALUES ('payslips', 'payslips', true);

-- Allow authenticated users to upload payslip PDFs
CREATE POLICY "Authenticated users can upload payslips"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'payslips');

-- Allow public read access (for QR code direct download)
CREATE POLICY "Public read access for payslips"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'payslips');

-- Allow authenticated users to update/overwrite their uploads
CREATE POLICY "Authenticated users can update payslips"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'payslips');
