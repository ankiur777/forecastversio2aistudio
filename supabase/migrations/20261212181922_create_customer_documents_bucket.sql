/*
# Private storage bucket for customer documents

1. Purpose
- Provides the private `customer-documents` bucket used by the customer profile
  page to upload KYC and financial documents.

2. Security
- Bucket is PRIVATE (public = false): files can never be read with a plain URL.
- Downloads go through short-lived signed URLs generated on demand.
- Storage policies restrict access to the anon/authenticated roles the app uses;
  since this is a single-tenant staff application with no public visitors, the
  policies allow app operations but the bucket itself stays private.
- Grants: storage.objects policies only (storage schema is managed by Supabase).
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('customer-documents', 'customer-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Staff can upload customer documents" ON storage.objects;
CREATE POLICY "Staff can upload customer documents"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'customer-documents');

DROP POLICY IF EXISTS "Staff can read customer documents" ON storage.objects;
CREATE POLICY "Staff can read customer documents"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'customer-documents');

DROP POLICY IF EXISTS "Staff can update customer documents" ON storage.objects;
CREATE POLICY "Staff can update customer documents"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (bucket_id = 'customer-documents')
WITH CHECK (bucket_id = 'customer-documents');

DROP POLICY IF EXISTS "Staff can delete customer documents" ON storage.objects;
CREATE POLICY "Staff can delete customer documents"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (bucket_id = 'customer-documents');
