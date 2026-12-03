-- SoundTwin Supabase Schema (Hardened RLS + RPCs)
-- Run this in your Supabase SQL Editor to initialize tables, indexes, RLS, RPCs, and Realtime.

create extension if not exists pgcrypto;

-- 1. User Music & Audio Twin Fingerprints (private by default — never publicly queryable)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text check (email is null or char_length(email) <= 254),
  display_name text not null check (char_length(display_name) between 1 and 60),
  -- User's own metadata
  self_city text not null check (char_length(self_city) between 1 and 80),
  self_country text not null check (char_length(self_country) between 1 and 80),
  self_country_norm text not null check (char_length(self_country_norm) between 1 and 80),
  self_age int not null check (self_age >= 18 and self_age <= 110),
  self_zodiac text not null check (char_length(self_zodiac) between 1 and 20),
  self_zodiac_norm text not null check (char_length(self_zodiac_norm) between 1 and 20),
  self_join_year int check (self_join_year >= 2006 and self_join_year <= 2030),
  self_listening_time text check (self_listening_time is null or char_length(self_listening_time) <= 60),
  -- Optional private social handle (revealed only on mutual opt-in via RPC)
  social_handle text check (social_handle is null or char_length(social_handle) <= 80),
  -- Their Wrapped Audio Twin's metadata (from screenshots/form)
  twin_city text check (twin_city is null or char_length(twin_city) <= 80),
  twin_country text not null check (char_length(twin_country) between 1 and 80),
  twin_country_norm text not null check (char_length(twin_country_norm) between 1 and 80),
  twin_age int check (twin_age >= 18 and twin_age <= 110),
  twin_zodiac text not null check (char_length(twin_zodiac) between 1 and 20),
  twin_zodiac_norm text not null check (char_length(twin_zodiac_norm) between 1 and 20),
  twin_join_year int check (twin_join_year >= 2006 and twin_join_year <= 2030),
  twin_listening_time text check (twin_listening_time is null or char_length(twin_listening_time) <= 60),
  -- Shared music overlap from Wrapped Audio Twin slides ("How you're connected" + "From your twin's library")
  core_artist text not null check (char_length(core_artist) between 1 and 100),
  standout_artist text check (standout_artist is null or char_length(standout_artist) <= 100),
  shared_artist_count int check (shared_artist_count is null or (shared_artist_count >= 1 and shared_artist_count <= 500)),
  top_genre text check (top_genre is null or char_length(top_genre) <= 80),
  repeat_track text check (repeat_track is null or char_length(repeat_track) <= 120),
  repeat_track_artist text check (repeat_track_artist is null or char_length(repeat_track_artist) <= 100),
  repeat_track_plays int check (repeat_track_plays is null or (repeat_track_plays >= 1 and repeat_track_plays <= 50000)),
  recommended_track text check (recommended_track is null or char_length(recommended_track) <= 120),
  recommended_track_artist text check (recommended_track_artist is null or char_length(recommended_track_artist) <= 100),
  -- Flags
  is_adult_confirmed boolean not null default false,
  email_alerts_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_self_match
  on public.profiles (self_country_norm, self_zodiac_norm, self_join_year);

create index if not exists idx_profiles_twin_match
  on public.profiles (twin_country_norm, twin_zodiac_norm, twin_join_year);

-- 2. Matches (Exact Twins & Audio Cousins)
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  match_type text not null check (match_type in ('exact_twin', 'audio_cousin')),
  score int not null default 0,
  shared_reasons jsonb not null default '[]'::jsonb,
  user_a_confirmed_twin boolean not null default false,
  user_b_confirmed_twin boolean not null default false,
  user_a_reveal_handle boolean not null default false,
  user_b_reveal_handle boolean not null default false,
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);

create unique index if not exists idx_matches_unique_pair
  on public.matches (least(user_a, user_b), greatest(user_a, user_b));

-- 3. Realtime Chat Messages (strict https:// validation on track_url to prevent XSS)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  track_url text check (track_url is null or (char_length(track_url) <= 500 and track_url ~* '^https://')),
  track_title text check (track_title is null or char_length(track_title) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_match_created
  on public.messages (match_id, created_at asc);

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;

-- Profiles RLS: read-only for own row; all writes go through validated server API (/api/match)
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- Matches RLS: participants can SELECT only; consent flags are mutated ONLY via hardened RPCs below
drop policy if exists "Participants can view matches" on public.matches;
drop policy if exists "Participants can update match flags" on public.matches;

create policy "Participants can view matches"
  on public.matches for select
  using (auth.uid() = user_a or auth.uid() = user_b);

-- Messages RLS: only match participants can read and send messages
drop policy if exists "Match participants can read messages" on public.messages;
drop policy if exists "Match participants can send messages" on public.messages;

create policy "Match participants can read messages"
  on public.messages for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

create policy "Match participants can send messages"
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

-- 4. Hardened SECURITY DEFINER RPCs so a participant can ONLY mutate their own consent flag
create or replace function public.set_match_reveal_handle(p_match_id uuid, p_reveal boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_other_id uuid;
  v_other_handle text := null;
begin
  update public.matches
  set
    user_a_reveal_handle = case when user_a = auth.uid() then p_reveal else user_a_reveal_handle end,
    user_b_reveal_handle = case when user_b = auth.uid() then p_reveal else user_b_reveal_handle end
  where id = p_match_id
    and (user_a = auth.uid() or user_b = auth.uid())
  returning * into v_match;

  if not found then
    raise exception 'Match not found or unauthorized';
  end if;

  if v_match.user_a_reveal_handle and v_match.user_b_reveal_handle then
    v_other_id := case when v_match.user_a = auth.uid() then v_match.user_b else v_match.user_a end;
    select social_handle into v_other_handle from public.profiles where id = v_other_id;
  end if;

  return jsonb_build_object(
    'my_revealed', case when v_match.user_a = auth.uid() then v_match.user_a_reveal_handle else v_match.user_b_reveal_handle end,
    'other_revealed', case when v_match.user_a = auth.uid() then v_match.user_b_reveal_handle else v_match.user_a_reveal_handle end,
    'revealed_handle', v_other_handle
  );
end;
$$;

create or replace function public.confirm_match_twin(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
begin
  update public.matches
  set
    user_a_confirmed_twin = case when user_a = auth.uid() then true else user_a_confirmed_twin end,
    user_b_confirmed_twin = case when user_b = auth.uid() then true else user_b_confirmed_twin end
  where id = p_match_id
    and match_type = 'exact_twin'
    and (user_a = auth.uid() or user_b = auth.uid())
  returning * into v_match;

  if not found then
    raise exception 'Exact twin match not found or unauthorized';
  end if;

  return jsonb_build_object(
    'my_confirmed', case when v_match.user_a = auth.uid() then v_match.user_a_confirmed_twin else v_match.user_b_confirmed_twin end,
    'other_confirmed', case when v_match.user_a = auth.uid() then v_match.user_b_confirmed_twin else v_match.user_a_confirmed_twin end,
    'is_confirmed_twin', (v_match.user_a_confirmed_twin and v_match.user_b_confirmed_twin)
  );
end;
$$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on public.profiles to authenticated;
grant select on public.matches to authenticated;
grant select, insert on public.messages to authenticated;
grant execute on function public.set_match_reveal_handle(uuid, boolean) to authenticated;
grant execute on function public.confirm_match_twin(uuid) to authenticated;

-- Enable Realtime on messages and matches
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.matches;
