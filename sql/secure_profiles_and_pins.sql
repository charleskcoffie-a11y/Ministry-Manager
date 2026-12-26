-- ============================================================
--  SECURE PROFILES, PINS AND PERSONAL RECORDS
--  Run in: Supabase → SQL Editor → New query → Run
--
--  Run this AFTER the matching app version is live. It is safe to run again.
--  1. Only an admin can approve people or make someone an admin.
--  2. PINs are stored as one-way hashes and checked in the database.
--  3. Personal records can only be opened by the person who owns them.
--  4. Reminders remember when they were last marked done.
--  The last query lists anything still open; it should return no rows.
-- ============================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
-- An earlier setup script may have installed it in the public schema.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension
             WHERE extname = 'pgcrypto' AND extnamespace <> 'extensions'::regnamespace) THEN
    ALTER EXTENSION pgcrypto SET SCHEMA extensions;
  END IF;
END $$;

-- ── 1. PROFILES ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND is_admin AND approved
  );
$$;

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'user_profiles'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.user_profiles', p.policyname);
  END LOOP;
END $$;

CREATE POLICY "profiles_read" ON public.user_profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles_update" ON public.user_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles_admin_delete" ON public.user_profiles FOR DELETE TO authenticated
  USING (public.is_admin());
-- No insert policy: the sign-up trigger creates profiles.

CREATE OR REPLACE FUNCTION public.guard_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- auth.uid() is null in the SQL Editor, which stays unrestricted.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND (
       NEW.id IS DISTINCT FROM OLD.id
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.approved IS DISTINCT FROM OLD.approved
    OR NEW.is_admin IS DISTINCT FROM OLD.is_admin
  ) THEN
    RAISE EXCEPTION 'Only an admin can change approval or admin access.' USING ERRCODE = '42501';
  END IF;
  -- An app copy that has not refreshed yet must not put a readable PIN back.
  IF NEW.pin IS NOT NULL THEN
    RAISE EXCEPTION 'PINs are no longer stored here. Refresh the app.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- ── 2. PINS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_pins (
  user_id         UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  pin_hash        TEXT NOT NULL,
  pin_length      SMALLINT NOT NULL,
  failed_attempts SMALLINT NOT NULL DEFAULT 0,
  locked_until    TIMESTAMPTZ
);

-- No policies: only the functions below can reach this table.
ALTER TABLE public.user_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_pins FROM anon, authenticated;

INSERT INTO public.user_pins (user_id, pin_hash, pin_length)
SELECT id, extensions.crypt(pin, extensions.gen_salt('bf', 10)), length(pin)
FROM public.user_profiles
WHERE pin IS NOT NULL AND pin <> ''
ON CONFLICT (user_id) DO NOTHING;

UPDATE public.user_profiles SET pin = NULL WHERE pin IS NOT NULL;

DROP TRIGGER IF EXISTS guard_user_profile ON public.user_profiles;
CREATE TRIGGER guard_user_profile BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_profile();

-- Length of the caller's PIN, or null when none is set.
CREATE OR REPLACE FUNCTION public.my_pin_length()
RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT pin_length::INTEGER FROM public.user_pins WHERE user_id = auth.uid(); $$;

-- Returns 'ok', 'wrong', 'locked' or 'unset'. Five wrong tries lock the PIN for five minutes.
CREATE OR REPLACE FUNCTION public.check_my_pin(entered_pin TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  stored public.user_pins%ROWTYPE;
  attempts INTEGER;
BEGIN
  SELECT * INTO stored FROM public.user_pins WHERE user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unset'; END IF;
  IF stored.locked_until > now() THEN RETURN 'locked'; END IF;

  IF stored.pin_hash = extensions.crypt(coalesce(entered_pin, ''), stored.pin_hash) THEN
    UPDATE public.user_pins SET failed_attempts = 0, locked_until = NULL WHERE user_id = auth.uid();
    RETURN 'ok';
  END IF;

  attempts := stored.failed_attempts + 1;
  UPDATE public.user_pins SET
    failed_attempts = CASE WHEN attempts >= 5 THEN 0 ELSE attempts END,
    locked_until = CASE WHEN attempts >= 5 THEN now() + INTERVAL '5 minutes' END
  WHERE user_id = auth.uid();
  RETURN CASE WHEN attempts >= 5 THEN 'locked' ELSE 'wrong' END;
END;
$$;

-- Sets a first PIN, or replaces one when current_pin is right. Same results as check_my_pin.
CREATE OR REPLACE FUNCTION public.set_my_pin(new_pin TEXT, current_pin TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  outcome TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = '42501'; END IF;
  IF new_pin IS NULL OR new_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'A PIN must be 4 to 6 digits.' USING ERRCODE = '22023';
  END IF;
  outcome := public.check_my_pin(current_pin);
  IF outcome NOT IN ('ok', 'unset') THEN RETURN outcome; END IF;

  INSERT INTO public.user_pins (user_id, pin_hash, pin_length)
  VALUES (auth.uid(), extensions.crypt(new_pin, extensions.gen_salt('bf', 10)), length(new_pin))
  ON CONFLICT (user_id) DO UPDATE SET
    pin_hash = EXCLUDED.pin_hash, pin_length = EXCLUDED.pin_length,
    failed_attempts = 0, locked_until = NULL;
  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_pin(target_user UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can reset a PIN.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.user_pins WHERE user_id = target_user;
END;
$$;

REVOKE ALL ON FUNCTION public.my_pin_length(), public.check_my_pin(TEXT),
  public.set_my_pin(TEXT, TEXT), public.admin_reset_pin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_pin_length(), public.check_my_pin(TEXT),
  public.set_my_pin(TEXT, TEXT), public.admin_reset_pin(UUID) TO authenticated;

-- The old counseling code is no longer used (that page asks for the login PIN)
-- and was kept in a table every user can read.
DELETE FROM public.uploaded_documents WHERE id = 'counseling_master_code';

-- ── 3. PERSONAL RECORDS ─────────────────────────────────────
-- Early setup scripts added open policies such as "Public access". Policies add
-- up, so one of those left behind would still expose everything in the table.
DO $$
DECLARE
  t TEXT;
  p RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'diary_entries', 'tasks', 'reminders', 'ideas', 'sermons', 'sermon_talk_notes',
    'sermon_talk_points', 'meeting_minutes', 'counseling_sessions', 'church_programs',
    'book_of_worship_favorites', 'book_of_worship_notes', 'song_canvas_favorites'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
    ) THEN
      RAISE EXCEPTION 'Table % has no user_id yet. Run sql/per_user_migration.sql first.', t;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY "owner_only" ON public.%I FOR ALL TO authenticated
         USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', t);
  END LOOP;
END $$;

-- ── 4. REMINDERS ────────────────────────────────────────────
ALTER TABLE public.reminders ADD COLUMN IF NOT EXISTS last_done_at TIMESTAMPTZ;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ── CHECK: should return no rows ────────────────────────────
SELECT 'readable PIN left on a profile' AS problem, count(*)::TEXT AS detail
FROM public.user_profiles WHERE pin IS NOT NULL HAVING count(*) > 0
UNION ALL
SELECT 'open policy on ' || tablename, policyname FROM pg_policies
WHERE schemaname = 'public' AND tablename IN (
    'diary_entries', 'tasks', 'reminders', 'ideas', 'sermons', 'sermon_talk_notes',
    'sermon_talk_points', 'meeting_minutes', 'counseling_sessions', 'church_programs',
    'book_of_worship_favorites', 'book_of_worship_notes', 'song_canvas_favorites')
  AND policyname <> 'owner_only';
