-- VEYΛORA ARCADE: Supabase backend foundation
-- Run AFTER social/supabase-setup.sql and social/social-network-setup.sql.
-- Auth is Supabase. Firebase remains in place for voice/video and in-site chat.
-- Never put a Supabase service_role key in browser code.

create extension if not exists pgcrypto;

-- Admins are managed only from the SQL editor. The browser cannot add itself.
create table if not exists public.arcade_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.arcade_admins enable row level security;

create or replace function public.is_arcade_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.arcade_admins a where a.user_id = auth.uid()
  );
$$;
revoke all on function public.is_arcade_admin() from public;
grant execute on function public.is_arcade_admin() to authenticated;

-- Requests are private: only a verified arcade admin can read or review them.
-- Anonymous visitors may submit a request, but cannot read the table.
create table if not exists public.arcade_account_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 30),
  requested_username text not null unique check (requested_username ~ '^[a-z0-9_]{3,20}$'),
  invited_by text not null check (char_length(invited_by) between 2 and 30),
  email text not null check (char_length(email) between 5 and 120),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.arcade_account_requests enable row level security;
drop policy if exists "visitors submit arcade account requests" on public.arcade_account_requests;
create policy "visitors submit arcade account requests"
on public.arcade_account_requests for insert to anon, authenticated
with check (
  status = 'pending' and reviewed_by is null and reviewed_at is null
);
drop policy if exists "arcade admins read requests" on public.arcade_account_requests;
create policy "arcade admins read requests"
on public.arcade_account_requests for select to authenticated
using (public.is_arcade_admin());
drop policy if exists "arcade admins review requests" on public.arcade_account_requests;
create policy "arcade admins review requests"
on public.arcade_account_requests for update to authenticated
using (public.is_arcade_admin())
with check (public.is_arcade_admin() and reviewed_by = auth.uid());

grant insert on public.arcade_account_requests to anon, authenticated;
grant select, update on public.arcade_account_requests to authenticated;

-- Per-account saved games. Game catalog itself remains in the static website.
create table if not exists public.arcade_game_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 120),
  save_type text not null check (save_type in ('favorite','recent')),
  played_at timestamptz not null default now(),
  primary key (user_id, game_id, save_type)
);
alter table public.arcade_game_saves enable row level security;
drop policy if exists "users read own game saves" on public.arcade_game_saves;
create policy "users read own game saves" on public.arcade_game_saves
for select to authenticated using (auth.uid() = user_id);
drop policy if exists "users write own game saves" on public.arcade_game_saves;
create policy "users write own game saves" on public.arcade_game_saves
for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "users update own game saves" on public.arcade_game_saves;
create policy "users update own game saves" on public.arcade_game_saves
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "users delete own game saves" on public.arcade_game_saves;
create policy "users delete own game saves" on public.arcade_game_saves
for delete to authenticated using (auth.uid() = user_id);

-- Supabase-backed presence for signed-in arcade users. Firebase presence remains
-- active during the migration because existing call/chat features still use it.
create table if not exists public.arcade_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 20),
  display_name text not null check (char_length(display_name) between 1 and 30),
  activity text not null default 'In Arcade' check (char_length(activity) <= 40),
  last_seen_at timestamptz not null default now()
);
create index if not exists arcade_presence_last_seen_idx on public.arcade_presence(last_seen_at desc);
alter table public.arcade_presence enable row level security;
drop policy if exists "signed in users read arcade presence" on public.arcade_presence;
create policy "signed in users read arcade presence" on public.arcade_presence
for select to authenticated using (true);
drop policy if exists "users create own arcade presence" on public.arcade_presence;
create policy "users create own arcade presence" on public.arcade_presence
for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "users update own arcade presence" on public.arcade_presence;
create policy "users update own arcade presence" on public.arcade_presence
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "users delete own arcade presence" on public.arcade_presence;
create policy "users delete own arcade presence" on public.arcade_presence
for delete to authenticated using (auth.uid() = user_id);

-- Realtime subscriptions for the new tables.
do $$
begin
  alter publication supabase_realtime add table public.arcade_presence;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- IMPORTANT: after creating Colton's Supabase Auth user in Authentication > Users,
-- run this with Colton's exact auth email to grant owner-only request access:
-- insert into public.arcade_admins(user_id)
-- select id from auth.users where email = 'colton@arcade.veyaora.app'
-- on conflict do nothing;


-- Arcade usernames use internal Supabase Auth aliases; account requests do not need email addresses.
alter table public.arcade_account_requests alter column email drop not null;
