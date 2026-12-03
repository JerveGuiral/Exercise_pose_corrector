-- Pip Coach cloud schema. Run once in Supabase → SQL Editor → New query → Run.
-- Safe to re-run: everything uses "if not exists" / "or replace".
--
-- Privacy: only session summaries (scores, rep counts, fault counts) are uploaded.
-- Video and body keypoints never leave the phone.

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 24),
  avatar text not null default 'teal',
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- ---------------------------------------------------------------- backups (settings, profile, plan, reminders)
create table if not exists public.backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  profile jsonb,
  settings jsonb,
  plan jsonb,
  reminders jsonb,
  updated_at timestamptz not null default now()
);
alter table public.backups enable row level security;

drop policy if exists "own backup" on public.backups;
create policy "own backup" on public.backups
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------- sessions (summaries only)
create table if not exists public.sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date timestamptz not null,
  exercise_id text not null,
  exercise_name text not null,
  score int,
  amount int not null default 0,
  duration_ms int not null default 0,
  sets int not null default 1,
  clean_reps int not null default 0,
  top_faults text[] not null default '{}',
  rep_scores int[] not null default '{}',
  tally jsonb not null default '{}',
  primary key (user_id, id)
);
create index if not exists sessions_user_date on public.sessions (user_id, date desc);
alter table public.sessions enable row level security;

drop policy if exists "own sessions" on public.sessions;
create policy "own sessions" on public.sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------- challenges
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (char_length(title) between 1 and 40),
  created_by uuid not null references auth.users (id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '7 days'
);

create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;

-- Membership check that does not recurse through RLS.
create or replace function public.is_member(cid uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from challenge_members where challenge_id = cid and user_id = auth.uid());
$$;

drop policy if exists "members read challenge" on public.challenges;
create policy "members read challenge" on public.challenges
  for select using (public.is_member(id) or created_by = auth.uid());

drop policy if exists "members read members" on public.challenge_members;
create policy "members read members" on public.challenge_members
  for select using (public.is_member(challenge_id));

drop policy if exists "leave challenge" on public.challenge_members;
create policy "leave challenge" on public.challenge_members
  for delete using (user_id = auth.uid());

-- Create a 7-day challenge with a short invite code; the creator joins automatically.
create or replace function public.create_challenge(p_title text) returns public.challenges
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
  new_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  loop
    -- 6 characters without look-alikes (no 0/O, 1/I/L).
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
    end loop;
    exit when not exists (select 1 from challenges where code = new_code);
  end loop;
  insert into challenges (code, title, created_by) values (new_code, left(trim(p_title), 40), auth.uid()) returning * into c;
  insert into challenge_members (challenge_id, user_id) values (c.id, auth.uid());
  return c;
end;
$$;

-- Join by invite code.
create or replace function public.join_challenge(p_code text) returns public.challenges
language plpgsql security definer set search_path = public as $$
declare
  c public.challenges;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into c from challenges where code = upper(trim(p_code));
  if c.id is null then raise exception 'No challenge with that code'; end if;
  if c.ends_at < now() then raise exception 'That challenge has ended'; end if;
  insert into challenge_members (challenge_id, user_id) values (c.id, auth.uid()) on conflict do nothing;
  return c;
end;
$$;

-- Leaderboard ranked by CLEAN reps (score 85+), not raw reps, so good form wins.
-- Members only; exposes display names and totals, never individual sessions.
create or replace function public.challenge_leaderboard(cid uuid)
returns table (user_id uuid, display_name text, avatar text, clean_reps bigint, sessions bigint, avg_score int, is_me boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_member(cid) then raise exception 'Not a member of this challenge'; end if;
  return query
    select m.user_id,
           coalesce(nullif(p.display_name, ''), 'Anonymous') as display_name,
           coalesce(p.avatar, 'teal') as avatar,
           coalesce(sum(s.clean_reps), 0)::bigint as clean_reps,
           count(s.id)::bigint as sessions,
           round(avg(s.score))::int as avg_score,
           m.user_id = auth.uid() as is_me
    from challenge_members m
    join challenges c on c.id = m.challenge_id
    left join profiles p on p.id = m.user_id
    left join sessions s on s.user_id = m.user_id and s.date between c.starts_at and c.ends_at
    where m.challenge_id = cid
    group by m.user_id, p.display_name, p.avatar
    order by clean_reps desc, avg_score desc nulls last, sessions desc;
end;
$$;

-- Signed-in users only (functions are executable by PUBLIC/anon by default).
revoke execute on function public.create_challenge(text) from public, anon;
revoke execute on function public.join_challenge(text) from public, anon;
revoke execute on function public.challenge_leaderboard(uuid) from public, anon;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.create_challenge(text) to authenticated;
grant execute on function public.join_challenge(text) to authenticated;
grant execute on function public.challenge_leaderboard(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- ---------------------------------------------------------------- posture scans (scores and angles only, no keypoints)
create table if not exists public.scans (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date timestamptz not null,
  score int not null,
  metrics jsonb not null default '[]',
  primary key (user_id, id)
);
alter table public.scans enable row level security;

drop policy if exists "own scans" on public.scans;
create policy "own scans" on public.scans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------- feedback & crash reports
-- Testers send feedback and the app sends crash reports here. Anyone (signed in or not) may
-- insert; nobody can read through the API. Read them in the Supabase dashboard (Table editor).
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('bug', 'idea', 'other', 'crash')),
  message text not null check (char_length(message) between 1 and 4000),
  rating smallint check (rating between 1 and 5),
  app_version text check (char_length(app_version) <= 40),
  context jsonb not null default '{}'::jsonb check (pg_column_size(context) <= 16000)
);

alter table public.feedback enable row level security;

drop policy if exists "anyone can send feedback" on public.feedback;
create policy "anyone can send feedback" on public.feedback
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;
