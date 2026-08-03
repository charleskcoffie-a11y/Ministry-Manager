-- ============================================================
--  ADMIN SETUP
--  Run in: Supabase → SQL Editor → New query → Run
-- ============================================================

-- 1. Add is_admin column to user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Mark yourself as admin
UPDATE public.user_profiles
  SET is_admin = TRUE
  WHERE email = 'charleskcoffie@gmail.com';

-- 3. Helper function to check if the current user is admin
--    (SECURITY DEFINER bypasses RLS for this check, preventing circular reference)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND is_admin = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- 4. Admin policy: admin can read and update ALL user profiles
DROP POLICY IF EXISTS "Admin can manage all profiles" ON public.user_profiles;
CREATE POLICY "Admin can manage all profiles"
  ON public.user_profiles FOR ALL
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());
