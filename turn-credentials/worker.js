/** VEYΛORA TURN credential issuer. Secrets stay in Cloudflare Worker environment. */
const ALLOWED_ORIGIN = "https://coolboy8297.github.io";
function corsHeaders(origin) {
  const headers = {"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Accept","Access-Control-Max-Age":"86400","Vary":"Origin"};
  if (origin === ALLOWED_ORIGIN) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);
    if (origin && origin !== ALLOWED_ORIGIN) return new Response("Origin not allowed", {status:403,headers});
    if (request.method === "OPTIONS") return new Response(null, {status:204,headers});
    if (request.method !== "GET") return new Response("Method not allowed", {status:405,headers});
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return new Response(JSON.stringify({error:"TURN issuer is not configured"}), {status:503,headers:{...headers,"Content-Type":"application/json","Cache-Control":"no-store"}});
    try {
      const upstream = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/" + encodeURIComponent(env.TURN_KEY_ID) + "/credentials/generate-ice-servers", {
        method:"POST",
        headers:{"Authorization":"Bearer " + env.TURN_KEY_API_TOKEN,"Content-Type":"application/json"},
        body:JSON.stringify({ttl:3600})
      });
      const body = await upstream.text();
      return new Response(body, {status:upstream.status,headers:{...headers,"Content-Type":"application/json","Cache-Control":"no-store"}});
    } catch (_) {
      return new Response(JSON.stringify({error:"TURN credential request failed"}), {status:502,headers:{...headers,"Content-Type":"application/json","Cache-Control":"no-store"}});
    }
  }
}