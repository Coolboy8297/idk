/* VEYΛORA Arcade Supabase client bootstrap.
   Uses the same public project config as VEYΛORA Social.
   The anon/publishable key is browser-safe only when RLS is enabled.
   Never place a service_role key in this file. */
(() => {
  "use strict";
  const url = window.VEYAORA_SUPABASE_URL;
  const key = window.VEYAORA_SUPABASE_ANON_KEY;
  if (!window.supabase || !url || !key) {
    console.error("VEYΛORA Supabase did not initialize: check the shared Supabase config and SDK.");
    window.veyaoraSupabase = null;
    return;
  }
  try {
    window.veyaoraSupabase = window.supabase.createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      realtime: { params: { eventsPerSecond: 10 } }
    });
  } catch (error) {
    console.error("VEYΛORA Supabase initialization failed:", error);
    window.veyaoraSupabase = null;
  }
})();
