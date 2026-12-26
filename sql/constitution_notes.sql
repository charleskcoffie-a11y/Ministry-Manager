-- ============================================================
--  CONSTITUTION NOTES AND FAVOURITES
--  Run in: Supabase → SQL Editor → New query → Run
--  Safe to run more than once. Until it has been run, the app
--  keeps notes and favourites on the device where they were made,
--  and uploads them the next time the Constitution page opens.
--
--  Each person sees only their own notes and favourites.
--  The bookmarks made before this were in one list shared by
--  everyone. They are copied to the admin's account, and the old
--  list is left as it is.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.constitution_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  version     TEXT NOT NULL CHECK (version IN ('main', 'draft')),
  passage_id  TEXT NOT NULL,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  note        TEXT NOT NULL DEFAULT '',
  label       TEXT,
  excerpt     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, version, passage_id)
);

ALTER TABLE public.constitution_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "constitution_notes_user_policy" ON public.constitution_notes;
CREATE POLICY "constitution_notes_user_policy" ON public.constitution_notes FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.constitution_notes TO authenticated;

INSERT INTO public.constitution_notes (user_id, version, passage_id, is_favorite, note, label, excerpt)
SELECT
  admin.id,
  CASE WHEN item ->> 'version' = 'draft' THEN 'draft' ELSE 'main' END,
  regexp_replace(item ->> 'id', '-so-match-\d+$', ''),
  TRUE,
  COALESCE(item ->> 'note', ''),
  item ->> 'soLabel',
  left(item ->> 'text', 300)
FROM public.uploaded_documents AS saved
CROSS JOIN LATERAL jsonb_array_elements(saved.content::jsonb) AS item
CROSS JOIN (SELECT id FROM public.user_profiles WHERE is_admin ORDER BY id LIMIT 1) AS admin
WHERE saved.id = 'standing_orders_bookmarks'
  AND COALESCE(item ->> 'id', '') <> '' AND COALESCE(item ->> 'text', '') <> ''
ON CONFLICT (user_id, version, passage_id) DO NOTHING;

COMMIT;

-- Should show one policy, and the number of notes and favourites copied.
SELECT
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'constitution_notes') AS policies,
  (SELECT count(*) FROM public.constitution_notes) AS saved_items;
