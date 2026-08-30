-- Run this in your Supabase SQL Editor (Dashboard → SQL Editor → New query)

-- 1. Create the user_profiles table
create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  approved boolean not null default false,
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Enable Row Level Security
alter table public.user_profiles enable row level security;

-- 3. Allow users to read their own profile only
create policy "Users can read own profile"
  on public.user_profiles
  for select
  using (auth.uid() = id);

-- 4. Trigger: auto-create a profile (unapproved) when a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.user_profiles (id, email, approved, notifications_enabled)
  values (new.id, new.email, false, true);
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
