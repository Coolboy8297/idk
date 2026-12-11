# Hollow Shift – Render Relay

**Live server:** `https://hollow-shift.onrender.com`  
**WebSocket URL for the game:** `wss://hollow-shift.onrender.com`

## Deploy settings

- Root Directory: `hollow-shift-relay`
- Build: `npm install`
- Start: `npm start`
- No env vars required

## Rooms

Players pick a room name in the game (lobby1, lobby2, friends, …).  
Host and join must use the **same room name** to meet.

## Local test

```bash
cd hollow-shift-relay
npm install
npm start
```

Game URL: `ws://127.0.0.1:10000`

Free Render services sleep after ~15 min idle; first reconnect can take 30–60s.
