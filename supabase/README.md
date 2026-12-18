# VEYΛORA Supabase call setup

This config moves **one-to-one voice/video calling** to Supabase: online call discovery uses Supabase Presence, and invitations, SDP offers/answers, and ICE candidates use Supabase database tables. Community chat, website-wide player count, and group calls still use the existing Firebase community service.

## 1. Create the Supabase project

Create a Supabase project. In Authentication settings, enable **Allow anonymous sign-ins**. VEYΛORA uses anonymous Supabase identities so players do not need another email/password login.

## 2. Create the call tables

Open **SQL Editor** in the Supabase dashboard and run the complete file:

`supabase/veyaora-call-signaling.sql`

The SQL creates the invitation and ICE-signal tables, enables row-level security, limits rows to the two participants, and adds both tables to Realtime.

If the SQL Editor reports that a table is already in the Realtime publication, the setup can still be okay; the script checks publication membership before adding the tables.

## 3. Add the browser keys

In Supabase, copy the **Project URL** and the **Publishable key** (or the legacy `anon` public key). Open:

`js/supabase-config.js`

Fill in:

```js
window.VEYAORA_SUPABASE_CONFIG = {
  url: "https://YOUR-PROJECT-REF.supabase.co",
  anonKey: "YOUR-PUBLISHABLE-OR-ANON-KEY"
};
```

The publishable/anon key is intended for browser use. **Never put a `service_role` key or a secret API key in this file.**

## 4. Commit and test

Commit the config change, then reload VEYΛORA on both devices. Both players need to reload once so their online-presence record receives its Supabase user ID. Then test a voice call first, followed by video.

## Important

- One-to-one call signaling uses Supabase after this change.
- The direct-call player list and one-to-one call signaling use Supabase, so direct calls do not depend on Firebase.
- Community chat, website-wide player count, and group calls still use Firebase.
- Supabase carries the signaling messages, not the actual camera/microphone stream. WebRTC still needs a TURN relay for networks that block direct peer-to-peer connections. The existing TURN Worker URL in `js/firebase-config.js` must be set to a deployed Worker endpoint for relay support.
- Do not share dashboard passwords, service-role keys, or secret API keys.
