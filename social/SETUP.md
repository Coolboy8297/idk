# VEYΛORA Social — Supabase setup
The Social app now uses Supabase instead of Firebase. GitHub Pages still hosts the website.

## 1. Create a Supabase project
1. Visit https://supabase.com/ and create a project.
2. In Project Settings → API, copy the Project URL and anon/public key.
3. Open `social/supabase-config.js` in this repository and replace the two placeholders.
   - The anon/public key is intended for browser use with Row Level Security enabled.
   - NEVER put the service_role key in website code or share it in chat.

## 2. Create the database and storage
1. In Supabase, open SQL Editor → New query.
2. Open `social/supabase-setup.sql` in GitHub, copy all of it, paste into SQL Editor, and click Run.
3. The SQL creates profiles, tracks, posts, guestbooks, row-level security policies, profile-on-signup trigger, and public media buckets with owner-only upload policies.

## 3. Authentication
In Authentication → URL Configuration, add your GitHub Pages Social URL to the allowed redirect/site URLs, for example:
`https://coolboy8297.github.io/idk/social/`
For the first test, you can turn email confirmation off under Authentication → Providers → Email. If it stays on, users must confirm their email before logging in.

## 4. Test
Open `https://coolboy8297.github.io/idk/social/`, create an account with a unique 3–20 character username, then test editing your profile, uploading an MP3 you own or have permission to share, and posting.

## Notes
- Existing Firebase data is not automatically migrated. The new app starts with Supabase data.
- GitHub Pages remains the frontend host; Supabase handles accounts, database, and uploads.
- Public profile fields, posts, guestbook entries, and uploaded audio/images are public by design. Don't post private information. Report/block tools and moderation are still needed before a wide public launch.
