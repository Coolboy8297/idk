-- VEYΛORA SOCIAL NETWORK EXPANSION
-- Run this entire file in Supabase Dashboard > SQL Editor > New query.
-- Adds friends, private friend-only messages, likes, comments, notifications and online status.

create extension if not exists pgcrypto;

alter table public.profiles add column if not exists last_seen_at timestamptz;

create table if not exists public.friend_requests (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint friend_requests_not_self check (requester_id <> recipient_id),
 constraint friend_requests_unique_pair unique(requester_id,recipient_id)
);
create table if not exists public.user_blocks (
 blocker_id uuid not null references public.profiles(id) on delete cascade,
 blocked_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(blocker_id,blocked_id),
 constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
create table if not exists public.direct_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 1000),
 created_at timestamptz not null default now(),
 constraint direct_messages_not_self check(sender_id <> recipient_id)
);
create table if not exists public.post_likes (
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(post_id,user_id)
);
create table if not exists public.post_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(char_length(body) between 1 and 300),
 created_at timestamptz not null default now()
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 actor_id uuid not null references public.profiles(id) on delete cascade,
 type text not null check(type in ('friend_request','friend_accepted','like','comment','message')),
 reference_id uuid,
 read_at timestamptz,
 created_at timestamptz not null default now(),
 constraint notifications_not_self check(user_id <> actor_id)
);

create index if not exists friend_requests_recipient_status_idx on public.friend_requests(recipient_id,status);
create index if not exists friend_requests_requester_status_idx on public.friend_requests(requester_id,status);
create index if not exists direct_messages_pair_created_idx on public.direct_messages(sender_id,recipient_id,created_at);
create index if not exists post_comments_post_created_idx on public.post_comments(post_id,created_at);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);

create or replace function public.vey_are_friends(a uuid,b uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(
  select 1 from public.friend_requests f
  where f.status='accepted'
   and ((f.requester_id=a and f.recipient_id=b) or (f.requester_id=b and f.recipient_id=a))
 )
 and not exists(select 1 from public.user_blocks x where (x.blocker_id=a and x.blocked_id=b) or (x.blocker_id=b and x.blocked_id=a));
$$;
revoke all on function public.vey_are_friends(uuid,uuid) from public;
grant execute on function public.vey_are_friends(uuid,uuid) to authenticated;

alter table public.friend_requests enable row level security;
alter table public.user_blocks enable row level security;
alter table public.direct_messages enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "friend request participants read" on public.friend_requests;
create policy "friend request participants read" on public.friend_requests for select to authenticated using(auth.uid()=requester_id or auth.uid()=recipient_id);
drop policy if exists "send friend request" on public.friend_requests;
create policy "send friend request" on public.friend_requests for insert to authenticated with check(auth.uid()=requester_id and not exists(select 1 from public.user_blocks b where (b.blocker_id=requester_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=requester_id)));
drop policy if exists "recipient accepts request" on public.friend_requests;
create policy "recipient accepts request" on public.friend_requests for update to authenticated using(auth.uid()=recipient_id and status='pending') with check(auth.uid()=recipient_id and status='accepted');
drop policy if exists "participants remove request" on public.friend_requests;
create policy "participants remove request" on public.friend_requests for delete to authenticated using(auth.uid()=requester_id or auth.uid()=recipient_id);

drop policy if exists "users read own blocks" on public.user_blocks;
create policy "users read own blocks" on public.user_blocks for select to authenticated using(auth.uid()=blocker_id);
drop policy if exists "users create own blocks" on public.user_blocks;
create policy "users create own blocks" on public.user_blocks for insert to authenticated with check(auth.uid()=blocker_id);
drop policy if exists "users remove own blocks" on public.user_blocks;
create policy "users remove own blocks" on public.user_blocks for delete to authenticated using(auth.uid()=blocker_id);

drop policy if exists "friends read direct messages" on public.direct_messages;
create policy "friends read direct messages" on public.direct_messages for select to authenticated using((auth.uid()=sender_id or auth.uid()=recipient_id) and public.vey_are_friends(sender_id,recipient_id));
drop policy if exists "friends send direct messages" on public.direct_messages;
create policy "friends send direct messages" on public.direct_messages for insert to authenticated with check(auth.uid()=sender_id and public.vey_are_friends(sender_id,recipient_id));

drop policy if exists "public read post likes" on public.post_likes;
create policy "public read post likes" on public.post_likes for select using(true);
drop policy if exists "users like as themselves" on public.post_likes;
create policy "users like as themselves" on public.post_likes for insert to authenticated with check(auth.uid()=user_id);
drop policy if exists "users unlike as themselves" on public.post_likes;
create policy "users unlike as themselves" on public.post_likes for delete to authenticated using(auth.uid()=user_id);

drop policy if exists "public read comments" on public.post_comments;
create policy "public read comments" on public.post_comments for select using(true);
drop policy if exists "signed in comment" on public.post_comments;
create policy "signed in comment" on public.post_comments for insert to authenticated with check(auth.uid()=user_id);
drop policy if exists "author delete comment" on public.post_comments;
create policy "author delete comment" on public.post_comments for delete to authenticated using(auth.uid()=user_id);

drop policy if exists "users read own notifications" on public.notifications;
create policy "users read own notifications" on public.notifications for select to authenticated using(auth.uid()=user_id);
drop policy if exists "actor creates notification" on public.notifications;
create policy "actor creates notification" on public.notifications for insert to authenticated with check(auth.uid()=actor_id and auth.uid()<>user_id);
drop policy if exists "users mark own notifications" on public.notifications;
create policy "users mark own notifications" on public.notifications for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "users delete own notifications" on public.notifications;
create policy "users delete own notifications" on public.notifications for delete to authenticated using(auth.uid()=user_id);

-- Presence is only a rough activity indicator. Profiles remain public as in the existing setup.
drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update" on public.profiles for update using(auth.uid()=id) with check(auth.uid()=id);
