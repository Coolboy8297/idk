// Hollow Shift WebSocket Relay
// Live: wss://hollow-shift.onrender.com

const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 10000;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Hollow Shift relay is running\n");
});

const wss = new WebSocketServer({ server });

const rooms = new Map();
let nextId = 1;

function send(ws, type, data = {}) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify({ type, ...data }));
  }
}

function broadcast(room, type, data = {}, exceptId = null) {
  for (const [id, p] of room.players) {
    if (id !== exceptId) send(p.ws, type, data);
  }
}

function playerList(room) {
  const list = {};
  for (const [id, p] of room.players) {
    list[id] = { name: p.name, role_pref: p.rolePref, ready: !!p.ready };
  }
  return list;
}

function ensureRoom(roomId, creatorId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { hostId: creatorId, players: new Map() });
  }
  return rooms.get(roomId);
}

wss.on("connection", (ws) => {
  const id = nextId++;
  let roomId = null;
  let name = `Player ${id}`;
  let rolePref = "survivor";
  let ready = false;

  console.log(`[+] peer ${id} connected`);
  send(ws, "welcome", { id });

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const type = msg.type;

    if (type === "host" || type === "join") {
      roomId = String(msg.room || "default");
      name = msg.name || name;
      rolePref = msg.role_pref || "survivor";

      const room = ensureRoom(roomId, id);
      if (room.players.size >= 5) {
        send(ws, "error", { message: "Room is full (max 5)." });
        return;
      }

      if (!room.players.has(room.hostId)) {
        room.hostId = id;
      }

      room.players.set(id, { ws, name, rolePref, ready: false });
      const amHost = room.hostId === id;

      console.log(`[${type}] ${id} in room "${roomId}" host=${room.hostId}`);
      send(ws, "joined", {
        room: roomId,
        is_host: amHost,
        players: playerList(room),
      });
      broadcast(room, "players", { players: playerList(room) }, id);
      return;
    }

    if (type === "role") {
      rolePref = msg.role_pref || rolePref;
      if (roomId && rooms.has(roomId)) {
        const room = rooms.get(roomId);
        const p = room.players.get(id);
        if (p) {
          p.rolePref = rolePref;
          broadcast(room, "players", { players: playerList(room) });
        }
      }
      return;
    }

    if (type === "ready") {
      ready = !!msg.ready;
      if (roomId && rooms.has(roomId)) {
        const room = rooms.get(roomId);
        const p = room.players.get(id);
        if (p) {
          p.ready = ready;
          broadcast(room, "players", { players: playerList(room) });
        }
      }
      return;
    }

    if (type === "start") {
      if (!roomId || !rooms.has(roomId)) return;
      const room = rooms.get(roomId);
      if (room.hostId !== id) {
        send(ws, "error", { message: "Only the host can start the match." });
        return;
      }

      const ids = [...room.players.keys()];
      const killerCandidates = ids.filter(
        (pid) => room.players.get(pid).rolePref === "killer"
      );
      const killerPeer = killerCandidates.length > 0 ? killerCandidates[0] : ids[0];
      const survivorPeers = [];
      for (const pid of ids) {
        if (pid === killerPeer) continue;
        if (survivorPeers.length < 4) survivorPeers.push(pid);
      }
      while (survivorPeers.length < 4) survivorPeers.push(0);

      const mapSeed = Math.floor(Math.random() * 2147483647);
      const assigned = {};
      assigned[killerPeer] = "killer";
      for (const pid of survivorPeers) {
        if (pid !== 0) assigned[pid] = "survivor";
      }

      console.log(`[start] room "${roomId}" seed=${mapSeed} killer=${killerPeer}`);
      broadcast(room, "match_start", {
        map_seed: mapSeed,
        assigned,
        killer_peer: killerPeer,
        survivor_peers: survivorPeers,
      });
      return;
    }

    if (type === "input" || type === "state" || type === "rpc") {
      if (!roomId || !rooms.has(roomId)) return;
      const room = rooms.get(roomId);
      broadcast(room, type, { from: id, ...msg }, id);
      return;
    }
  });

  ws.on("close", () => {
    console.log(`[-] peer ${id} disconnected`);
    if (roomId && rooms.has(roomId)) {
      const room = rooms.get(roomId);
      room.players.delete(id);
      if (room.players.size === 0) {
        rooms.delete(roomId);
        console.log(`[room] "${roomId}" closed`);
      } else {
        if (room.hostId === id) {
          room.hostId = room.players.keys().next().value;
          console.log(`[host] passed to ${room.hostId}`);
        }
        broadcast(room, "players", { players: playerList(room) });
      }
    }
  });

  ws.on("error", (err) => {
    console.log(`[err] peer ${id}`, err.message);
  });
});

server.listen(PORT, () => {
  console.log(`Hollow Shift relay listening on port ${PORT}`);
});
