/*
 * Reuse the same public Supabase project settings as VEYΛORA Social.
 * These are browser-safe publishable credentials; never put service_role or secret keys here.
 */
window.VEYAORA_SUPABASE_CONFIG = {
  url: window.VEYAORA_SUPABASE_URL || "",
  anonKey: window.VEYAORA_SUPABASE_ANON_KEY || ""
};
