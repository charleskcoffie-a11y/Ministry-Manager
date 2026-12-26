-- ============================================================
--  DEVOTION LIBRARY
--  Run in: Supabase → SQL Editor → New query → Run
--  Safe to run more than once. Until it has been run, the app
--  keeps devotions on the device where they were written, and
--  uploads them the next time the Devotion page opens after.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.devotions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  devotion_date       DATE NOT NULL,
  title               TEXT NOT NULL,
  scripture           TEXT NOT NULL,
  content             TEXT NOT NULL,
  reflection_question TEXT NOT NULL,
  prayer              TEXT NOT NULL,
  card_reflection     TEXT,
  season_id           TEXT,
  calendar_tag        TEXT,
  length              TEXT NOT NULL DEFAULT 'standard',
  audience            TEXT NOT NULL DEFAULT 'everyone',
  language            TEXT NOT NULL DEFAULT 'en',
  reviewed            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_devotions_user_date
  ON public.devotions (user_id, devotion_date DESC);

ALTER TABLE public.devotions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "devotions_user_policy" ON public.devotions;
CREATE POLICY "devotions_user_policy" ON public.devotions FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.devotions TO authenticated;
