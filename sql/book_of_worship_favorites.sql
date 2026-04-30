-- Stores favourited Book of Worship sections (shared across all users, no auth required)
CREATE TABLE IF NOT EXISTS public.book_of_worship_favorites (
  section_id  INTEGER PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.book_of_worship_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read bow favorites" ON public.book_of_worship_favorites;
CREATE POLICY "Allow public read bow favorites"
  ON public.book_of_worship_favorites FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert bow favorites" ON public.book_of_worship_favorites;
CREATE POLICY "Allow public insert bow favorites"
  ON public.book_of_worship_favorites FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete bow favorites" ON public.book_of_worship_favorites;
CREATE POLICY "Allow public delete bow favorites"
  ON public.book_of_worship_favorites FOR DELETE USING (true);
