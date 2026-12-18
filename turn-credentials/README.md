# VEYΛORA TURN relay setup

WebRTC calls request short-lived TURN ICE servers from a Cloudflare Worker. The Worker keeps its Cloudflare TURN key secrets off the public GitHub Pages frontend. Never put either secret in js/firebase-config.js, js/script.js, or another public file.

## One-time account setup

1. In Cloudflare, enable Realtime TURN and create a TURN key. Privately copy its key ID and API token/secret.
2. Open this folder in a terminal with Wrangler installed and logged into your Cloudflare account.
3. Run:
   ```sh
   npx wrangler deploy
   npx wrangler secret put TURN_KEY_ID
   npx wrangler secret put TURN_KEY_API_TOKEN
   ```
   Enter secrets only at Wrangler private prompts. Do not paste them into ChatGPT, GitHub, or the website.
4. Wrangler will show a Worker URL ending in workers.dev. Put that full URL in window.VEYAORA_TURN_CREDENTIALS_URL in js/firebase-config.js. The Worker handles the route path.
5. Commit the endpoint URL setting and wait for GitHub Pages to redeploy. The endpoint URL is public; the TURN key secrets remain in Cloudflare Worker secrets.

## Verification

Open the arcade and start a call. In the browser console, a successful credential fetch prints [VEYΛORA TURN] Short-lived TURN credentials loaded. The peer connection uses the returned TURN and STUN ICE servers, which enables relay candidates when direct networking is blocked. If the endpoint is unconfigured or unavailable, the call falls back to trying direct STUN and logs the TURN issue.

Cloudflare TURN usage may incur charges when used without the Realtime SFU. Check current pricing and usage before enabling it for public users, and configure usage alerts/limits where available.