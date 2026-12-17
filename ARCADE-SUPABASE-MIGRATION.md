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

The old Arcade accounts were local profile/password checks, not Supabase Auth users. Supabase cannot securely inherit those browser-only accounts automatically. Existing players must be connected to real Supabase Auth users before the new login can work.

Arcade and Social should use the **same Supabase Auth user** whenever a person already has a Social account. This keeps one identity across both parts of VEYΛORA.

- Arcade-only accounts use internal Auth aliases: `colton@arcade.veyaora.app`, `ethan@arcade.veyaora.app`, `john@arcade.veyaora.app`, and `noah@arcade.veyaora.app`. Players sign in with their username and password; they do not type an email.
- In **Authentication → Settings / Sign In**, turn off email confirmation for this project because these internal aliases are not mailboxes and cannot receive confirmation messages.
- Create each user in **Authentication → Users → Add user → Create new user** with the matching internal alias, the chosen password, and user metadata such as `{"username":"colton","display_name":"Colton"}`.
- Set Colton's password only in the Supabase Dashboard. Never put it in GitHub files, SQL checked into the repository, or browser JavaScript.
- Ethan, John, and Noah can keep their existing password when their Auth users are provisioned, if that is the password they want to retain.
- New account requests no longer ask for an email. When approving a request, create its Auth user with `<requested_username>@arcade.veyaora.app` and metadata containing that username.

After confirming Colton's Auth user, run this in SQL Editor to grant the account-request inbox permission:

```sql
insert into public.arcade_admins(user_id)
select id from auth.users
where lower(raw_user_meta_data->>'username') = 'colton'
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
