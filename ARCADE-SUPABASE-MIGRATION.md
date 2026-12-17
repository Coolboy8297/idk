# VEYΛORA Arcade — Supabase migration

This is a staged migration. GitHub Pages remains the website host. Supabase is being introduced for Arcade accounts, account requests, game saves, and new presence. Firebase is intentionally retained for the existing voice/video calling and in-website chat/texting.

## Database setup

1. In Supabase, open **SQL Editor → New query**.
2. Run `social/supabase-setup.sql` if the Social tables are not already installed.
3. Run `social/social-network-setup.sql` if the Social friend, message, notification, and presence tables are not already installed.
4. Run `arcade-supabase-setup.sql`.
5. In **Authentication → URL Configuration**, add:
   - Site URL: `https://coolboy8297.github.io/idk/`
   - Redirect URL: `https://coolboy8297.github.io/idk/**`

## Existing Arcade accounts

The old Arcade accounts were local profile/password checks, not Supabase Auth users. Supabase cannot securely inherit those browser-only accounts automatically. Each existing player must be provisioned once in **Authentication → Users** before the new Supabase login can be enabled.

Use a username-based login alias for the legacy player accounts:
- `colton@arcade.veyaora.app`
- `ethan@arcade.veyaora.app`
- `john@arcade.veyaora.app`
- `noah@arcade.veyaora.app`

Set each password in the Supabase Dashboard. Do not put passwords in GitHub files, SQL checked into the repository, or browser JavaScript. Colton's password should be entered only in the Dashboard's user-creation form. Ethan, John, and Noah can retain their existing password when their Auth users are provisioned.

After creating Colton's Auth user, run this in SQL Editor to grant the account-request inbox permission:

```sql
insert into public.arcade_admins(user_id)
select id from auth.users
where email = 'colton@arcade.veyaora.app'
on conflict do nothing;
```

## What this migration adds

- Private account requests (visitors can submit; only the Arcade admin can read/review).
- Per-user favorite/recent game records.
- Supabase presence for signed-in Arcade users.
- Admin access controlled by the private `arcade_admins` table and RLS.

## What stays on Firebase

The existing Firebase Realtime Database and anonymous Firebase session are retained for current voice/video call signaling and in-website chat/texting during the migration. Do not delete Firebase configuration or database rules yet.

## Important

This SQL creates the backend foundation; it does not automatically create the four Auth users or migrate old localStorage data. The frontend switch must happen after those users are provisioned and tested. Never expose the Supabase `service_role` key.
