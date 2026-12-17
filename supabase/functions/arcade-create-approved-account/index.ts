import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://coolboy8297.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply(500, { error: "Server configuration is incomplete." });

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply(401, { error: "Sign in as the Arcade owner first." });

  const authClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: "Your session is invalid. Sign in again." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: adminRow, error: adminError } = await admin
    .from("arcade_admins").select("user_id").eq("user_id", authData.user.id).maybeSingle();
  if (adminError || !adminRow) return reply(403, { error: "Only Arcade admins can approve accounts." });

  let requestId = "";
  try {
    const body = await req.json();
    requestId = String(body?.request_id || "");
  } catch {
    return reply(400, { error: "Invalid request body." });
  }
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return reply(400, { error: "Invalid account request." });

  const { data: accountRequest, error: requestError } = await admin
    .from("arcade_account_requests")
    .select("id,name,requested_username,status")
    .eq("id", requestId).maybeSingle();
  if (requestError || !accountRequest) return reply(404, { error: "Account request not found." });
  if (accountRequest.status !== "pending") return reply(409, { error: "This request has already been reviewed." });

  const username = String(accountRequest.requested_username || "").toLowerCase();
  const displayName = String(accountRequest.name || "").trim().slice(0, 24);
  if (!/^[a-z0-9_]{3,20}$/.test(username) || displayName.length < 2) {
    return reply(400, { error: "The requested account details are invalid." });
  }

  const temporaryPassword = `Vya!${crypto.randomUUID()}9`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `${username}@arcade.veyaora.app`,
    password: temporaryPassword,
    email_confirm: true,
    user_metadata: { username, display_name: displayName, arcade_account: true, must_change_password: true },
  });
  if (createError || !created.user) return reply(409, { error: createError?.message || "Could not create this Arcade account." });

  const { data: updatedRows, error: updateError } = await admin
    .from("arcade_account_requests")
    .update({ status: "approved", reviewed_by: authData.user.id, reviewed_at: new Date().toISOString() })
    .eq("id", requestId).eq("status", "pending").select("id");
  if (updateError || !updatedRows?.length) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply(409, { error: "The request changed while being approved. No account was kept; refresh and try again." });
  }

  return reply(200, {
    success: true,
    username,
    temporary_password: temporaryPassword,
    message: "Account created. Copy the temporary password now; it will not be shown again.",
  });
});
