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

## Arcade account provisioning

- Arcade-only accounts use internal Auth aliases in the format `<username>@arcade.veyaora.app`. Players sign in with their username and password; they do not type an email.
- Colton's owner account is already provisioned as `colton@arcade.veyaora.app`, with username metadata `colton` and membership in `public.arcade_admins`.
- The Social Auth trigger skips Arcade aliases, so Arcade-only users do not get Social profiles.
- New account requests are reviewed from Colton's **Account requests** inbox. Approving a request calls the `arcade-create-approved-account` Edge Function.
- The Edge Function verifies the signed-in Arcade admin, creates the Auth user with the requested username metadata, and marks the request approved. It generates a one-time temporary password; the owner must give it to the new player securely. At first sign-in, the player is prompted to choose a permanent password.
- The temporary password is returned once and is not stored in the request table. Never put the Supabase `service_role` key in browser code or GitHub.

The previous browser-only profiles/password checks cannot be securely converted into Supabase Auth users without each player's password being re-established. The four existing display profiles remain in the Arcade UI, but only accounts actually present in Supabase Auth can sign in.

## What this migration adds

- Private account requests (visitors can submit; only the Arcade admin can read/review).
- Per-user favorite/recent game records.
- Supabase presence for signed-in Arcade users.
- Admin access controlled by the private `arcade_admins` table and RLS.

## What stays on Firebase

The existing Firebase Realtime Database and anonymous Firebase session are retained for current voice/video call signaling and in-website chat/texting during the migration. Do not delete Firebase configuration or database rules yet.

## Important

The database foundation and account-provisioning function are in place. The website changes are staged on the `supabase-backend-migration` branch and must be tested before merging into `main`. Never expose the Supabase `service_role` key.
