-- VEYΛORA Social: Supabase setup
-- Run this whole file in Supabase Dashboard > SQL Editor > New query.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 24),
  bio text not null default 'Welcome to my space!' check (char_length(bio) <= 500),
  meet text not null default '' check (char_length(meet) <= 180),
  theme text not null default '#4545aa' check (theme ~ '^#[0-9a-fA-F]{6}$'),
  background_url text not null default '' check (char_length(background_url) <= 500),
  avatar_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create table if not exists public.guestbook_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 300),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.posts enable row level security;
alter table public.guestbook_entries enable row level security;

drop policy if exists "profiles public read" on public.profiles;
create policy "profiles public read" on public.profiles for select using (true);
drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "tracks public read" on public.tracks;
create policy "tracks public read" on public.tracks for select using (true);
drop policy if exists "track owner insert" on public.tracks;
create policy "track owner insert" on public.tracks for insert with check (auth.uid() = user_id);
drop policy if exists "track owner delete" on public.tracks;
create policy "track owner delete" on public.tracks for delete using (auth.uid() = user_id);

drop policy if exists "posts public read" on public.posts;
create policy "posts public read" on public.posts for select using (true);
drop policy if exists "signed in create post" on public.posts;
create policy "signed in create post" on public.posts for insert with check (auth.uid() = user_id);
drop policy if exists "author delete post" on public.posts;
create policy "author delete post" on public.posts for delete using (auth.uid() = user_id);

drop policy if exists "guestbook public read" on public.guestbook_entries;
create policy "guestbook public read" on public.guestbook_entries for select using (true);
drop policy if exists "signed in sign guestbook" on public.guestbook_entries;
create policy "signed in sign guestbook" on public.guestbook_entries for insert with check (auth.uid() = author_id);
drop policy if exists "author delete guestbook entry" on public.guestbook_entries;
create policy "author delete guestbook entry" on public.guestbook_entries for delete using (auth.uid() = author_id);

-- Create a profile automatically when someone registers. This avoids client-side
-- profile creation races and keeps username claims unique in the database.
create or replace function public.handle_new_social_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  chosen_username text;
begin
  chosen_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if chosen_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Invalid profile username';
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, chosen_username, coalesce(new.raw_user_meta_data ->> 'display_name', chosen_username));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_social on auth.users;
create trigger on_auth_user_created_social
after insert on auth.users
for each row execute procedure public.handle_new_social_user();

-- Public read, authenticated owner uploads/deletes, files limited to safe types/sizes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
 ('social-avatars', 'social-avatars', true, 3145728, array['image/jpeg','image/png','image/webp']),
 ('social-music', 'social-music', true, 10485760, array['audio/mpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "social media public read" on storage.objects;
create policy "social media public read" on storage.objects for select using (bucket_id in ('social-avatars','social-music'));
drop policy if exists "social media owner upload" on storage.objects;
create policy "social media owner upload" on storage.objects for insert to authenticated
with check (bucket_id in ('social-avatars','social-music') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "social media owner update" on storage.objects;
create policy "social media owner update" on storage.objects for update to authenticated
using (bucket_id in ('social-avatars','social-music') and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id in ('social-avatars','social-music') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "social media owner delete" on storage.objects;
create policy "social media owner delete" on storage.objects for delete to authenticated
using (bucket_id in ('social-avatars','social-music') and (storage.foldername(name))[1] = auth.uid()::text);
