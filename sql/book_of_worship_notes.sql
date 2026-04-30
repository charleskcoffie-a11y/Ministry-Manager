-- ============================================================
-- Book of Worship – Notes & Annotations tables
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. Per-section notes (one note per section, upserted on save)
CREATE TABLE IF NOT EXISTS public.book_of_worship_notes (
  section_id  INTEGER PRIMARY KEY,
  note_text   TEXT        NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-update updated_at on every save
CREATE OR REPLACE FUNCTION public.bow_notes_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bow_notes_updated_at ON public.book_of_worship_notes;
CREATE TRIGGER bow_notes_updated_at
  BEFORE UPDATE ON public.book_of_worship_notes
  FOR EACH ROW EXECUTE FUNCTION public.bow_notes_set_updated_at();

-- RLS: public read/write (shared app, no per-user auth)
ALTER TABLE public.book_of_worship_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bow_notes_select" ON public.book_of_worship_notes;
DROP POLICY IF EXISTS "bow_notes_insert" ON public.book_of_worship_notes;
DROP POLICY IF EXISTS "bow_notes_update" ON public.book_of_worship_notes;
DROP POLICY IF EXISTS "bow_notes_delete" ON public.book_of_worship_notes;

CREATE POLICY "bow_notes_select" ON public.book_of_worship_notes FOR SELECT USING (true);
CREATE POLICY "bow_notes_insert" ON public.book_of_worship_notes FOR INSERT WITH CHECK (true);
CREATE POLICY "bow_notes_update" ON public.book_of_worship_notes FOR UPDATE USING (true);
CREATE POLICY "bow_notes_delete" ON public.book_of_worship_notes FOR DELETE USING (true);


-- ============================================================
-- 2. Colour-coded highlight annotations (many per section)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.book_of_worship_annotations (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id  INTEGER     NOT NULL,
  color       TEXT        NOT NULL DEFAULT 'yellow',
  text        TEXT        NOT NULL,
  page_ref    INTEGER,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS bow_annotations_section_idx
  ON public.book_of_worship_annotations (section_id);

-- RLS: public read/write
ALTER TABLE public.book_of_worship_annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bow_annotations_select" ON public.book_of_worship_annotations;
DROP POLICY IF EXISTS "bow_annotations_insert" ON public.book_of_worship_annotations;
DROP POLICY IF EXISTS "bow_annotations_update" ON public.book_of_worship_annotations;
DROP POLICY IF EXISTS "bow_annotations_delete" ON public.book_of_worship_annotations;

CREATE POLICY "bow_annotations_select" ON public.book_of_worship_annotations FOR SELECT USING (true);
CREATE POLICY "bow_annotations_insert" ON public.book_of_worship_annotations FOR INSERT WITH CHECK (true);
CREATE POLICY "bow_annotations_update" ON public.book_of_worship_annotations FOR UPDATE USING (true);
CREATE POLICY "bow_annotations_delete" ON public.book_of_worship_annotations FOR DELETE USING (true);
