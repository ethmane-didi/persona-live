-- persona-live, Phase 4: accounts, a daily minutes cap, call sessions and ratings.
--
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It's safe to run again after edits (tables use IF NOT EXISTS, functions are replaced,
-- policies are dropped and re-created).
--
-- Who writes what:
--   profiles       created by a trigger when someone signs up. Users can read theirs, never edit it
--                  (so nobody can raise their own limit).
--   call_sessions  written only by start_call() (called by /api/token as the signed-in user),
--                  cancel_call() and livekit_event() (called by the LiveKit webhook with the secret key).
--   feedback       inserted by the signed-in user through /api/feedback; RLS checks it's theirs.
-- Row Level Security is on for every table: users only ever see their own rows.

-- ---------------------------------------------------------------------------
-- Settings (change here, then re-run)
--   free daily limit:        profiles.daily_minutes default (10)
--   longest single call:     1800 s in start_call()
--   minimum to start a call: 30 s in start_call()
--   join window:             12 min in private.used_seconds_today() (token TTL is 10 min)
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  daily_minutes integer not null default 10 check (daily_minutes between 0 and 1440),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon;
revoke insert, update, delete on table public.profiles from authenticated;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Users who signed up before this trigger existed.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- call_sessions: one row per LiveKit token / room
-- ---------------------------------------------------------------------------
create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  room_name text not null unique,
  persona_id text not null,
  max_seconds integer not null check (max_seconds > 0),  -- the user's remaining minutes when the call started
  created_at timestamptz not null default now(),         -- token issued
  joined_at timestamptz,                                  -- first time LiveKit saw the user join
  segment_started_at timestamptz,                         -- set while the user is in the room
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds >= 0), -- time actually spent in the room
  end_reason text
);

create index if not exists call_sessions_user_created_idx on public.call_sessions (user_id, created_at desc);

alter table public.call_sessions enable row level security;
revoke all on table public.call_sessions from anon;
revoke insert, update, delete on table public.call_sessions from authenticated;

drop policy if exists "call_sessions: read own" on public.call_sessions;
create policy "call_sessions: read own" on public.call_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- feedback: end-of-call ratings
-- ---------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid references public.call_sessions (id) on delete set null,
  persona_id text not null check (char_length(persona_id) between 1 and 40),
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists feedback_user_idx on public.feedback (user_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on table public.feedback from anon;
revoke update, delete on table public.feedback from authenticated;

drop policy if exists "feedback: read own" on public.feedback;
create policy "feedback: read own" on public.feedback
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "feedback: insert own" on public.feedback;
create policy "feedback: insert own" on public.feedback
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      session_id is null
      or exists (
        select 1 from public.call_sessions s
        where s.id = session_id and s.user_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Usage: seconds used today (UTC day)
-- ---------------------------------------------------------------------------
create or replace function private.day_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;

create or replace function private.used_seconds_today(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(
    case
      -- Finished: what LiveKit measured.
      when s.ended_at is not null then coalesce(s.duration_seconds, 0)
      -- In the room right now: time so far, capped at what this call was allowed.
      when s.segment_started_at is not null then
        least(s.max_seconds, coalesce(s.duration_seconds, 0)
          + extract(epoch from now() - s.segment_started_at)::integer)
      -- Token issued but LiveKit never reported a join, and the token has expired:
      -- the webhook was probably missed, so assume the whole allowance was used.
      when s.created_at < now() - interval '12 minutes' then s.max_seconds
      -- Token issued moments ago, not joined yet.
      else 0
    end), 0)::integer
  from public.call_sessions s
  where s.user_id = p_user
    and coalesce(s.joined_at, s.created_at) >= private.day_start();
$$;

revoke all on all functions in schema private from public, anon, authenticated;

-- What the page shows: "7 min left today".
create or replace function public.usage_today()
returns table (
  daily_seconds integer,
  used_seconds integer,
  remaining_seconds integer,
  resets_at timestamptz,
  active_call boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_daily integer;
  v_used integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select coalesce((select p.daily_minutes from public.profiles p where p.id = v_user), 10) * 60 into v_daily;
  v_used := private.used_seconds_today(v_user);
  return query select
    v_daily,
    v_used,
    v_daily - v_used,
    private.day_start() + interval '1 day',
    exists (
      select 1 from public.call_sessions s
      where s.user_id = v_user and s.ended_at is null and s.segment_started_at is not null
        and s.segment_started_at > now() - make_interval(secs => s.max_seconds + 300)
    );
end;
$$;

-- Called by /api/token as the signed-in user, before it creates a LiveKit token.
-- Atomic: locks the user's profile row so two tabs can't both start a call.
create or replace function public.start_call(p_room text, p_persona text)
returns table (session_id uuid, max_seconds integer, remaining_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_daily integer;
  v_remaining integer;
  v_max integer;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_room !~ '^lumi-[0-9a-f-]{36}$' then
    raise exception 'invalid_room' using errcode = '22023';
  end if;
  if p_persona is null or char_length(p_persona) not between 1 and 40 then
    raise exception 'invalid_persona' using errcode = '22023';
  end if;

  insert into public.profiles (id) values (v_user) on conflict (id) do nothing;
  select p.daily_minutes * 60 into v_daily from public.profiles p where p.id = v_user for update;

  -- A token that was never used to join is replaced by this one.
  -- (If LiveKit later reports a join for it anyway, livekit_event() re-opens and bills it.)
  update public.call_sessions s
     set ended_at = now(), duration_seconds = 0, end_reason = 'replaced'
   where s.user_id = v_user and s.joined_at is null and s.ended_at is null;

  -- One call at a time.
  if exists (
    select 1 from public.call_sessions s
    where s.user_id = v_user and s.ended_at is null and s.segment_started_at is not null
      and s.segment_started_at > now() - make_interval(secs => s.max_seconds + 300)
  ) then
    raise exception 'call_active' using errcode = 'P0001';
  end if;

  v_remaining := v_daily - private.used_seconds_today(v_user);
  if v_remaining < 30 then
    raise exception 'limit_reached' using errcode = 'P0001';
  end if;

  v_max := least(v_remaining, 1800);
  insert into public.call_sessions (user_id, room_name, persona_id, max_seconds)
  values (v_user, p_room, p_persona, v_max)
  returning id into v_id;

  return query select v_id, v_max, v_remaining;
end;
$$;

-- Called by the page when a call ends. It can only close a call LiveKit never saw
-- start (e.g. the connection failed), so it can't be used to dodge the count.
create or replace function public.cancel_call(p_session uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.call_sessions s
     set ended_at = now(), duration_seconds = 0, end_reason = 'cancelled'
   where s.id = p_session and s.user_id = auth.uid()
     and s.joined_at is null and s.ended_at is null;
$$;

-- Called only by /api/livekit/webhook (secret key). LiveKit is the source of truth
-- for when the user was actually in the room. Webhooks can arrive twice or out of
-- order, so every branch is idempotent.
create or replace function public.livekit_event(p_room text, p_identity text, p_event text, p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_event = 'participant_joined' then
    update public.call_sessions s
       set joined_at = coalesce(s.joined_at, p_at),
           segment_started_at = coalesce(s.segment_started_at, p_at),
           ended_at = null,
           end_reason = null
     where s.room_name = p_room and p_identity = 'user-' || s.user_id::text;

  elsif p_event in ('participant_left', 'participant_connection_aborted') then
    update public.call_sessions s
       set duration_seconds = coalesce(s.duration_seconds, 0)
             + greatest(0, extract(epoch from p_at - s.segment_started_at)::integer),
           segment_started_at = null,
           ended_at = p_at,
           end_reason = p_event
     where s.room_name = p_room and p_identity = 'user-' || s.user_id::text
       and s.segment_started_at is not null;

  elsif p_event = 'room_finished' then
    update public.call_sessions s
       set duration_seconds = coalesce(s.duration_seconds, 0)
             + greatest(0, extract(epoch from p_at - s.segment_started_at)::integer),
           segment_started_at = null,
           ended_at = p_at,
           end_reason = 'room_finished'
     where s.room_name = p_room and s.segment_started_at is not null;
  end if;
end;
$$;

-- Supabase lets anon/authenticated execute new public functions by default; be explicit.
revoke all on function public.usage_today() from public, anon;
revoke all on function public.start_call(text, text) from public, anon;
revoke all on function public.cancel_call(uuid) from public, anon;
revoke all on function public.livekit_event(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.usage_today() to authenticated;
grant execute on function public.start_call(text, text) to authenticated;
grant execute on function public.cancel_call(uuid) to authenticated;
grant execute on function public.livekit_event(text, text, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- RLS check (optional): run these in a separate query, replacing the uuid with a
-- real user id from Authentication → Users. Each should return only that user's rows.
--
--   begin;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}';
--   select * from public.profiles;       -- 1 row: yours
--   select * from public.call_sessions;  -- only yours
--   select * from public.feedback;       -- only yours
--   update public.profiles set daily_minutes = 999;  -- must fail: permission denied
--   rollback;
-- ---------------------------------------------------------------------------
