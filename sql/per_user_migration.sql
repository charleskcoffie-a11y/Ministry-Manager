-- ============================================================
--  PER-USER DATA MIGRATION  (existing-data safe)
--  Adds user_id to every personal table so each user sees
--  only their own data.
--
--  HOW TO RUN:
--  1. Go to Supabase → SQL Editor → New query
--  2. Replace 'your@email.com' (two places below) with YOUR email
--  3. Click Run
-- ============================================================

-- Store admin user id in a variable for reuse
DO $$
DECLARE
  admin_id UUID;
BEGIN
  SELECT id INTO admin_id FROM auth.users WHERE email = 'charleskcoffie@gmail.com' LIMIT 1;

  IF admin_id IS NULL THEN
    RAISE EXCEPTION 'No user found with that email. Make sure you have signed up first and confirmed your email.';
  END IF;

  RAISE NOTICE 'Assigning all existing data to admin (charleskcoffie@gmail.com): %', admin_id;


  -- ── 1. DIARY ENTRIES ───────────────────────────────────────
  ALTER TABLE public.diary_entries
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.diary_entries SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.diary_entries ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.diary_entries ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_diary_user_id ON public.diary_entries (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.diary_entries;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.diary_entries;
  DROP POLICY IF EXISTS "diary_user_policy" ON public.diary_entries;
  CREATE POLICY "diary_user_policy" ON public.diary_entries FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 2. TASKS ───────────────────────────────────────────────
  ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.tasks SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.tasks ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.tasks ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON public.tasks (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.tasks;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.tasks;
  DROP POLICY IF EXISTS "tasks_user_policy" ON public.tasks;
  CREATE POLICY "tasks_user_policy" ON public.tasks FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 3. REMINDERS ───────────────────────────────────────────
  ALTER TABLE public.reminders
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.reminders SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.reminders ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.reminders ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON public.reminders (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.reminders;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.reminders;
  DROP POLICY IF EXISTS "reminders_user_policy" ON public.reminders;
  CREATE POLICY "reminders_user_policy" ON public.reminders FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 4. IDEAS ───────────────────────────────────────────────
  ALTER TABLE public.ideas
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.ideas SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.ideas ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.ideas ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_ideas_user_id ON public.ideas (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.ideas;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.ideas;
  DROP POLICY IF EXISTS "ideas_user_policy" ON public.ideas;
  CREATE POLICY "ideas_user_policy" ON public.ideas FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 5. SERMONS ─────────────────────────────────────────────
  ALTER TABLE public.sermons
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.sermons SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.sermons ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.sermons ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_sermons_user_id ON public.sermons (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.sermons;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.sermons;
  DROP POLICY IF EXISTS "sermons_user_policy" ON public.sermons;
  CREATE POLICY "sermons_user_policy" ON public.sermons FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 6. SERMON TALK NOTES ───────────────────────────────────
  ALTER TABLE public.sermon_talk_notes
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.sermon_talk_notes SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.sermon_talk_notes ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.sermon_talk_notes ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_sermon_talk_notes_user_id ON public.sermon_talk_notes (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.sermon_talk_notes;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.sermon_talk_notes;
  DROP POLICY IF EXISTS "sermon_notes_user_policy" ON public.sermon_talk_notes;
  CREATE POLICY "sermon_notes_user_policy" ON public.sermon_talk_notes FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 7. SERMON TALK POINTS ──────────────────────────────────
  ALTER TABLE public.sermon_talk_points
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.sermon_talk_points SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.sermon_talk_points ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.sermon_talk_points ALTER COLUMN user_id SET DEFAULT auth.uid();

  DROP POLICY IF EXISTS "Allow all" ON public.sermon_talk_points;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.sermon_talk_points;
  DROP POLICY IF EXISTS "sermon_points_user_policy" ON public.sermon_talk_points;
  CREATE POLICY "sermon_points_user_policy" ON public.sermon_talk_points FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 8. MEETING MINUTES ─────────────────────────────────────
  ALTER TABLE public.meeting_minutes
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.meeting_minutes SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.meeting_minutes ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.meeting_minutes ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_meeting_minutes_user_id ON public.meeting_minutes (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.meeting_minutes;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.meeting_minutes;
  DROP POLICY IF EXISTS "meeting_minutes_user_policy" ON public.meeting_minutes;
  CREATE POLICY "meeting_minutes_user_policy" ON public.meeting_minutes FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 9. COUNSELING SESSIONS ─────────────────────────────────
  ALTER TABLE public.counseling_sessions
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.counseling_sessions SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.counseling_sessions ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.counseling_sessions ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_counseling_user_id ON public.counseling_sessions (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.counseling_sessions;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.counseling_sessions;
  DROP POLICY IF EXISTS "counseling_user_policy" ON public.counseling_sessions;
  CREATE POLICY "counseling_user_policy" ON public.counseling_sessions FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 10. CHURCH PROGRAMS ────────────────────────────────────
  ALTER TABLE public.church_programs
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.church_programs SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.church_programs ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.church_programs ALTER COLUMN user_id SET DEFAULT auth.uid();

  CREATE INDEX IF NOT EXISTS idx_church_programs_user_id ON public.church_programs (user_id);

  DROP POLICY IF EXISTS "Allow all" ON public.church_programs;
  DROP POLICY IF EXISTS "Allow authenticated" ON public.church_programs;
  DROP POLICY IF EXISTS "church_programs_user_policy" ON public.church_programs;
  CREATE POLICY "church_programs_user_policy" ON public.church_programs FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 11. BOOK OF WORSHIP FAVORITES ──────────────────────────
  ALTER TABLE public.book_of_worship_favorites
    DROP CONSTRAINT IF EXISTS book_of_worship_favorites_pkey;

  ALTER TABLE public.book_of_worship_favorites
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.book_of_worship_favorites SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.book_of_worship_favorites ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.book_of_worship_favorites ALTER COLUMN user_id SET DEFAULT auth.uid();
  ALTER TABLE public.book_of_worship_favorites ADD PRIMARY KEY (user_id, section_id);

  DROP POLICY IF EXISTS "Allow public read bow favorites" ON public.book_of_worship_favorites;
  DROP POLICY IF EXISTS "Allow public insert bow favorites" ON public.book_of_worship_favorites;
  DROP POLICY IF EXISTS "Allow public delete bow favorites" ON public.book_of_worship_favorites;
  DROP POLICY IF EXISTS "bow_favorites_user_policy" ON public.book_of_worship_favorites;
  CREATE POLICY "bow_favorites_user_policy" ON public.book_of_worship_favorites FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 12. BOOK OF WORSHIP NOTES ──────────────────────────────
  ALTER TABLE public.book_of_worship_notes
    DROP CONSTRAINT IF EXISTS book_of_worship_notes_pkey;

  ALTER TABLE public.book_of_worship_notes
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.book_of_worship_notes SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.book_of_worship_notes ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.book_of_worship_notes ALTER COLUMN user_id SET DEFAULT auth.uid();
  ALTER TABLE public.book_of_worship_notes ADD PRIMARY KEY (user_id, section_id);

  DROP POLICY IF EXISTS "bow_notes_select" ON public.book_of_worship_notes;
  DROP POLICY IF EXISTS "bow_notes_insert" ON public.book_of_worship_notes;
  DROP POLICY IF EXISTS "bow_notes_update" ON public.book_of_worship_notes;
  DROP POLICY IF EXISTS "bow_notes_delete" ON public.book_of_worship_notes;
  DROP POLICY IF EXISTS "bow_notes_user_policy" ON public.book_of_worship_notes;
  CREATE POLICY "bow_notes_user_policy" ON public.book_of_worship_notes FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── 13. SONG CANVAS FAVORITES ──────────────────────────────
  ALTER TABLE public.song_canvas_favorites
    DROP CONSTRAINT IF EXISTS song_canvas_favorites_pkey;

  ALTER TABLE public.song_canvas_favorites
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users (id) ON DELETE CASCADE;

  UPDATE public.song_canvas_favorites SET user_id = admin_id WHERE user_id IS NULL;

  ALTER TABLE public.song_canvas_favorites ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.song_canvas_favorites ALTER COLUMN user_id SET DEFAULT auth.uid();
  ALTER TABLE public.song_canvas_favorites ADD PRIMARY KEY (user_id, song_id);

  DROP POLICY IF EXISTS "Allow public read song canvas favorites" ON public.song_canvas_favorites;
  DROP POLICY IF EXISTS "Allow public insert song canvas favorites" ON public.song_canvas_favorites;
  DROP POLICY IF EXISTS "Allow public delete song canvas favorites" ON public.song_canvas_favorites;
  DROP POLICY IF EXISTS "song_canvas_user_policy" ON public.song_canvas_favorites;
  CREATE POLICY "song_canvas_user_policy" ON public.song_canvas_favorites FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);


  -- ── ALSO APPROVE ADMIN IN user_profiles ────────────────────
  INSERT INTO public.user_profiles (id, email, approved)
  VALUES (admin_id, 'charleskcoffie@gmail.com', true)
  ON CONFLICT (id) DO UPDATE SET approved = true;

  RAISE NOTICE 'Migration complete. All existing data assigned to: %', admin_id;
END $$;
