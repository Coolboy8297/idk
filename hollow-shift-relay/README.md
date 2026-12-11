# Hollow Shift – Render Relay

WebSocket relay for Hollow Shift multiplayer on Render.

## Deploy on Render

1. New → **Web Service**
2. Connect repo **Coolboy8297/idk**
3. Settings:
   - **Root Directory**: `hollow-shift-relay`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
4. Create Web Service

After deploy you get: `https://YOUR-NAME.onrender.com`

In the game use: `wss://YOUR-NAME.onrender.com`

## Local test

```bash
cd hollow-shift-relay
npm install
npm start
```

Connect game to `ws://127.0.0.1:10000`

Free Render services sleep after ~15 min idle; first reconnect can take 30–60s.
