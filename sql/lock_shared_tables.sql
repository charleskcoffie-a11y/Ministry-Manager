-- ============================================================
--  LOCK SHARED TABLES
--  Run in: Supabase → SQL Editor → New query → Run
--  Run after members_visitation.sql, which adds is_approved().
--  Safe to run more than once. It does not change any records.
--
--  Songs, the constitution and Book of Worship highlights are
--  shared by everyone who uses the app. Only signed-in, approved
--  people can read or change them after this.
--  To undo it, run unlock_shared_tables.sql.
-- ============================================================

BEGIN;

DO $$
DECLARE
  t TEXT;
  p RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'songs', 'standing_orders', 'uploaded_documents', 'book_of_worship_annotations'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    -- Policies add up, so an open one left behind would keep the table open.
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY "approved_only" ON public.%I FOR ALL TO authenticated
         USING ((SELECT public.is_approved())) WITH CHECK ((SELECT public.is_approved()))', t);
  END LOOP;
END $$;

COMMIT;
