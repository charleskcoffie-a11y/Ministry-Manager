-- ============================================================
--  UNDO lock_shared_tables.sql
--  Run in: Supabase → SQL Editor → New query → Run
--
--  Only needed if another app turns out to use these tables.
--  WARNING: this puts back the earlier rules, which let anyone
--  with the app's public key read and change these tables.
-- ============================================================

BEGIN;

DROP POLICY IF EXISTS "approved_only" ON public.songs;
DROP POLICY IF EXISTS "approved_only" ON public.standing_orders;
DROP POLICY IF EXISTS "approved_only" ON public.uploaded_documents;
DROP POLICY IF EXISTS "approved_only" ON public.book_of_worship_annotations;

CREATE POLICY "Public access" ON public.songs FOR ALL USING (true);
CREATE POLICY "Public access" ON public.standing_orders FOR ALL USING (true);
CREATE POLICY "Public access" ON public.uploaded_documents FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "bow_annotations_select" ON public.book_of_worship_annotations FOR SELECT USING (true);
CREATE POLICY "bow_annotations_insert" ON public.book_of_worship_annotations FOR INSERT WITH CHECK (true);
CREATE POLICY "bow_annotations_update" ON public.book_of_worship_annotations FOR UPDATE USING (true);
CREATE POLICY "bow_annotations_delete" ON public.book_of_worship_annotations FOR DELETE USING (true);

COMMIT;
