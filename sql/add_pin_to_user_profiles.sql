-- Add personal PIN column to user_profiles
-- Run in: Supabase → SQL Editor → New query → Run

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS pin TEXT DEFAULT NULL;
