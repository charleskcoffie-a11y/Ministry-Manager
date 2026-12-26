-- ============================================================
--  SUNDAY SERVICE PLANS  –  Table Setup
--  Run this in: Supabase → SQL Editor → New query → Run
--  Safe to run more than once.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.service_plans (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  service_date DATE NOT NULL,
  title        TEXT NOT NULL,
  details      JSONB NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_plans_user_date
  ON public.service_plans (user_id, service_date DESC);

ALTER TABLE public.service_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_plans_user_policy" ON public.service_plans;
CREATE POLICY "service_plans_user_policy" ON public.service_plans FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Let the app see the new table straight away.
NOTIFY pgrst, 'reload schema';
