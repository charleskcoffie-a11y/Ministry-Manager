-- ============================================================
--  LOCK MEETING MINUTES FILES
--  Run in: Supabase → SQL Editor → New query → Run
--  Run after members_visitation.sql, which adds is_approved().
--  Safe to run more than once. It does not change any files.
--
--  The app saves a copy of each meeting's minutes in the
--  meeting-minutes-json bucket. After this, approved people can
--  save copies and reach only the ones they saved themselves.
--  You can still open every file from Supabase → Storage.
-- ============================================================

BEGIN;

DROP POLICY IF EXISTS "Allow public upload" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read" ON storage.objects;
DROP POLICY IF EXISTS "Allow public delete" ON storage.objects;

DROP POLICY IF EXISTS "meeting_files_add" ON storage.objects;
CREATE POLICY "meeting_files_add" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'meeting-minutes-json' AND (SELECT public.is_approved()));

-- Saving the same meeting again replaces its copy, which needs read and update.
DROP POLICY IF EXISTS "meeting_files_read_own" ON storage.objects;
CREATE POLICY "meeting_files_read_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'meeting-minutes-json' AND owner_id = (SELECT auth.uid())::text
         AND (SELECT public.is_approved()));

DROP POLICY IF EXISTS "meeting_files_replace_own" ON storage.objects;
CREATE POLICY "meeting_files_replace_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'meeting-minutes-json' AND owner_id = (SELECT auth.uid())::text
         AND (SELECT public.is_approved()))
  WITH CHECK (bucket_id = 'meeting-minutes-json' AND owner_id = (SELECT auth.uid())::text
         AND (SELECT public.is_approved()));

COMMIT;
