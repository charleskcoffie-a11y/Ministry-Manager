-- ============================================================
--  MEMBERS & VISITATION  –  Table Setup
--  Run in: Supabase → SQL Editor → New query → Run
--  Safe to run more than once. It does not change existing data.
--
--  These tables hold private details about church members, so a
--  row can only be seen or changed by the signed-in, approved
--  user who created it. There is no admin override.
-- ============================================================

-- True when the signed-in user has been approved by the administrator.
CREATE OR REPLACE FUNCTION public.is_approved()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND approved = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.is_approved() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved() TO authenticated;


-- ── 1. MEMBERS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.church_members (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name        TEXT NOT NULL CHECK (btrim(full_name) <> ''),
  phone            TEXT,
  address          TEXT,
  group_name       TEXT,                 -- class, society or organisation
  birth_day        SMALLINT CHECK (birth_day BETWEEN 1 AND 31),
  birth_month      SMALLINT CHECK (birth_month BETWEEN 1 AND 12),
  birth_year       SMALLINT CHECK (birth_year BETWEEN 1900 AND 2200),   -- optional
  visit_every_days INTEGER DEFAULT 90 CHECK (visit_every_days > 0),     -- NULL = no regular visits
  notes            TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((birth_day IS NULL) = (birth_month IS NULL)),
  UNIQUE (id, user_id)
);

-- ── 2. VISITS ────────────────────────────────────────────────
-- The (member_id, user_id) key means a visit can only be attached
-- to a member belonging to the same user.
CREATE TABLE IF NOT EXISTS public.member_visits (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  member_id    UUID NOT NULL,
  visit_date   DATE NOT NULL,
  visit_type   TEXT NOT NULL DEFAULT 'Home visit',
  notes        TEXT,
  follow_up_on DATE,                     -- optional, replaces the usual next-visit date
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (member_id, user_id)
    REFERENCES public.church_members (id, user_id) ON DELETE CASCADE
);

-- ── 3. BEREAVEMENTS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.member_bereavements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  member_id     UUID NOT NULL,
  deceased_name TEXT NOT NULL CHECK (btrim(deceased_name) <> ''),
  relationship  TEXT,
  date_of_death DATE NOT NULL,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (member_id, user_id)
    REFERENCES public.church_members (id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_church_members_user ON public.church_members (user_id, full_name);
CREATE INDEX IF NOT EXISTS idx_member_visits_user ON public.member_visits (user_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_member_visits_member ON public.member_visits (member_id, user_id);
CREATE INDEX IF NOT EXISTS idx_member_bereavements_user ON public.member_bereavements (user_id);
CREATE INDEX IF NOT EXISTS idx_member_bereavements_member ON public.member_bereavements (member_id, user_id);

-- ── ACCESS RULES ─────────────────────────────────────────────
ALTER TABLE public.church_members      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_visits       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_bereavements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.church_members, public.member_visits, public.member_bereavements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.church_members, public.member_visits, public.member_bereavements TO authenticated;

DROP POLICY IF EXISTS "church_members_user_policy" ON public.church_members;
CREATE POLICY "church_members_user_policy" ON public.church_members FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()));

DROP POLICY IF EXISTS "member_visits_user_policy" ON public.member_visits;
CREATE POLICY "member_visits_user_policy" ON public.member_visits FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()));

DROP POLICY IF EXISTS "member_bereavements_user_policy" ON public.member_bereavements;
CREATE POLICY "member_bereavements_user_policy" ON public.member_bereavements FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved()));

-- Make the new tables visible to the app straight away.
NOTIFY pgrst, 'reload schema';
