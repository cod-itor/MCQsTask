-- Supabase Storage bucket for listening-card images (replaces base64 data URLs
-- inside PracticeSet.content for new uploads).
--
-- Public bucket: anyone with an object's URL can view it (needed so images keep
-- working in exported JSON, shared-set previews and copies). Object names are
-- `<userId>/<sha256-of-file>.<ext>`, so URLs can't be guessed or enumerated.
-- Listing, uploading, replacing and deleting are limited to the owner's own folder.
--
-- Guarded so it is a no-op on a plain Postgres database (e.g. Prisma's shadow DB),
-- which has no `storage` schema.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    RAISE NOTICE 'storage schema not found; skipping practice-images bucket';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('practice-images', 'practice-images', true, 5242880,
          ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
  ON CONFLICT (id) DO UPDATE
    SET public = EXCLUDED.public,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

  EXECUTE 'DROP POLICY IF EXISTS "practice-images: owner can read" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "practice-images: owner can upload" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "practice-images: owner can update" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "practice-images: owner can delete" ON storage.objects';

  EXECUTE $p$
    CREATE POLICY "practice-images: owner can read" ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'practice-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY "practice-images: owner can upload" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'practice-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY "practice-images: owner can update" ON storage.objects
      FOR UPDATE TO authenticated
      USING (bucket_id = 'practice-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
      WITH CHECK (bucket_id = 'practice-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
  EXECUTE $p$
    CREATE POLICY "practice-images: owner can delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (bucket_id = 'practice-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  $p$;
END
$$;
