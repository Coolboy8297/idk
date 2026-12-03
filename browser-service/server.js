"use strict";

const express = require("express");
const http = require("http");
const crypto = require("crypto");
const net = require("net");
const { chromium } = require("playwright");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT || 10000);
const ACCESS_KEY = process.env.BROWSER_ACCESS_KEY || "";
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

let browser;
let activePage;
let activeSocket;
let screenshotTimer;
let launching = null;

app.get("/", (_req, res) => {
  res.type("text").send("VEYΛORA remote browser service is online.");
});
app.get("/health", (_req, res) => {
  res.json({ ok: true, browser: Boolean(browser && browser.isConnected()) });
});

function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (net.isIP(host) === 4) {
    const p = host.split(".").map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168);
  }
  if (net.isIP(host) === 6) {
    return host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
  }
  return false;
}

function normalizeUrl(value) {
  let raw = String(value || "").trim();
  if (!raw) throw new Error("Enter a website address.");
  if (!/^https?:\/\//i.test(raw)) {
    raw = raw.includes(" ") ? "https://www.google.com/search?q=" + encodeURIComponent(raw) : "https://" + raw;
  }
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS websites are allowed.");
  if (isBlockedHost(url.hostname)) throw new Error("Local and private network addresses are blocked.");
  return url.href;
}

async function getBrowser() {
  if (browser && browser.isConnected()) return browser;
  if (!launching) {
    launching = chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--disable-background-networking"]
    }).then(value => {
      browser = value;
      browser.on("disconnected", () => { browser = null; activePage = null; });
      return value;
    }).finally(() => { launching = null; });
  }
  return launching;
}

async function sendScreenshot(ws) {
  if (!activePage || ws.readyState !== 1) return;
  try {
    const image = await activePage.screenshot({ type: "jpeg", quality: 45, timeout: 5000 });
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: "frame", image: image.toString("base64") }));
  } catch (_) {}
}

function stopScreenshots() {
  if (screenshotTimer) clearInterval(screenshotTimer);
  screenshotTimer = null;
}

async function handleMessage(ws, message) {
  let data;
  try { data = JSON.parse(message.toString()); } catch (_) { return; }
  const send = (type, extra = {}) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type, ...extra }));
  };

  try {
    if (data.type === "navigate") {
      const url = normalizeUrl(data.url);
      const b = await getBrowser();
      if (!activePage || activePage.isClosed()) {
        const context = await b.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: false });
        activePage = await context.newPage();
        await activePage.route("**/*", async route => {
          try {
            const target = new URL(route.request().url());
            if (!["http:", "https:"].includes(target.protocol) || isBlockedHost(target.hostname)) return route.abort();
          } catch (_) { return route.abort(); }
          return route.continue();
        });
      }
      console.log("[browser] Navigating to " + new URL(url).hostname);
      await activePage.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      console.log("[browser] Loaded " + new URL(url).hostname);
      send("status", { message: "Loaded " + new URL(url).hostname });
      await sendScreenshot(ws);
    } else if (!activePage || activePage.isClosed()) {
      send("status", { message: "Enter a website address to start." });
    } else if (data.type === "back") {
      await activePage.goBack({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
    } else if (data.type === "forward") {
      await activePage.goForward({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
    } else if (data.type === "reload") {
      await activePage.reload({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
    } else if (data.type === "click") {
      const x = Math.max(0, Math.min(1280, Number(data.x) || 0));
      const y = Math.max(0, Math.min(800, Number(data.y) || 0));
      await activePage.mouse.click(x, y);
    } else if (data.type === "scroll") {
      await activePage.mouse.wheel(0, Math.max(-1200, Math.min(1200, Number(data.delta) || 0)));
    } else if (data.type === "key") {
      const allowed = new Set(["Enter", "Backspace", "Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", " "]);
      if (allowed.has(data.key)) await activePage.keyboard.press(data.key);
    } else if (data.type === "type") {
      await activePage.keyboard.type(String(data.text || "").slice(0, 500));
    } else if (data.type === "address") {
      send("address", { url: activePage.url() });
    }
    await sendScreenshot(ws);
  } catch (error) {
    console.error("[browser] Action failed:", error && error.stack ? error.stack : error);
    send("status", { message: error.message || "Browser action failed." });
  }
}

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url, "http://localhost");
  const key = url.searchParams.get("key") || "";
  if (!ACCESS_KEY || !safeEqual(key, ACCESS_KEY)) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, ws => wss.emit("connection", ws, request));
});

wss.on("connection", ws => {
  console.log("[ws] Client connected.");
  if (activeSocket && activeSocket.readyState === 1) activeSocket.close(4001, "A new browser session connected.");
  activeSocket = ws;
  stopScreenshots();
  screenshotTimer = setInterval(() => sendScreenshot(ws), 900);
  ws.send(JSON.stringify({ type: "status", message: "Connected. Enter a website address." }));
  ws.on("message", message => handleMessage(ws, message));
  ws.on("close", (code, reason) => {
    console.log("[ws] Client disconnected. Code:", code, "Reason:", reason.toString());
    if (activeSocket === ws) {
      activeSocket = null;
      stopScreenshots();
    }
  });
  ws.on("error", error => console.error("[ws] Socket error:", error.message));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("VEYΛORA remote browser listening on " + PORT);
  if (!ACCESS_KEY) console.warn("BROWSER_ACCESS_KEY is missing. WebSocket sessions will be rejected.");
});

async function shutdown() {
  stopScreenshots();
  try { if (browser) await browser.close(); } catch (_) {}
  server.close(() => process.exit(0));
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);