// MaskChat server: random 1-on-1 matching + opaque message relay.
// Messages are end-to-end encrypted in the browsers; this server only sees ciphertext,
// stores nothing on disk, and keeps no message history.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === "1";          // set to 1 behind Render/Fly/Railway/nginx
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const MAX_PER_IP = +process.env.MAX_CONN_PER_IP || 5;
const TS_SITE = process.env.TURNSTILE_SITE_KEY || "", TS_SECRET = process.env.TURNSTILE_SECRET || "";   // Cloudflare Turnstile CAPTCHA (optional)
const TURN_URL = process.env.TURN_URL || "", TURN_USER = process.env.TURN_USER || "", TURN_PASS = process.env.TURN_PASS || "", FORCE_RELAY = process.env.FORCE_RELAY === "1";   // optional TURN server for voice calls
const BAN_MS = 60 * 60 * 1000, REPORTS_TO_BAN = 3;
const SALT = crypto.randomBytes(16).toString("hex");           // IPs are only kept as salted hashes, in memory
const PUB = fs.existsSync(path.join(__dirname, "public")) ? path.join(__dirname, "public") : __dirname;   // works with files in /public or at the top level
const FILES = { "/": "index.html", "/index.html": "index.html", "/app.js": "app.js", "/style.css": "style.css", "/terms": "terms.html", "/terms.html": "terms.html", "/privacy": "privacy.html", "/privacy.html": "privacy.html", "/meet": "meet.html", "/meet.html": "meet.html", "/meet.js": "meet.js" };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

const server = http.createServer((req, res) => {
  const host = req.headers.host || "";
  const sec = {
    "Content-Security-Policy": `default-src 'self'; script-src 'self'${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-src ${TS_SITE ? "https://challenges.cloudflare.com" : "'none'"}; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' ws://${host} wss://${host}${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Permissions-Policy": "camera=(self), microphone=(self), display-capture=(self), geolocation=()", "Cross-Origin-Opener-Policy": "same-origin"
  };
  const url = (req.url || "/").split("?")[0];
  if (url === "/health") { res.writeHead(200, sec); return res.end("ok"); }
  if (url === "/config.js") { res.writeHead(200, { ...sec, "Content-Type": TYPES[".js"], "Cache-Control": "no-cache" }); return res.end("window.CFG=" + JSON.stringify({ turnstile: TS_SITE, turn: TURN_URL ? { urls: TURN_URL.split(","), username: TURN_USER, credential: TURN_PASS } : null, relay: FORCE_RELAY }) + ";"); }
  const f = FILES[url];
  if (!f || req.method !== "GET") { res.writeHead(404, sec); return res.end("Not found"); }
  // Look in /public first, then next to server.js, so it works however the files were uploaded
  const tryRead = (list, cb) => { const p = list.shift(); if (!p) return cb(new Error("missing")); fs.readFile(p, (e, d) => e ? tryRead(list, cb) : cb(null, d)); };
  tryRead([path.join(__dirname, "public", f), path.join(__dirname, f)], (err, buf) => {
    if (err) { console.error("File not found in repo: " + f); res.writeHead(500, sec); return res.end("Error: missing file " + f); }
    res.writeHead(200, { ...sec, "Content-Type": TYPES[path.extname(f)], "Cache-Control": "no-cache" });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });
const clients = new Set(), waiting = new Set(), perIp = new Map(), bans = new Map(), reports = new Map();
const hashIp = ip => crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 16);
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const clean = a => Array.isArray(a) ? [...new Set(a.map(x => String(x).toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 20)).filter(Boolean))].slice(0, 5) : [];

// ---- Video meeting rooms (ephemeral, in memory). The server only relays encrypted signalling/chat; media is peer-to-peer. ----
const MAX_ROOM = +process.env.MAX_ROOM || 6;
const rooms = new Map();
function leaveRoom(c) {
  const id = c.room; if (!id) return; c.room = null;
  const set = rooms.get(id); if (!set) return;
  set.delete(c);
  if (!set.size) rooms.delete(id);
  for (const p of set) send(p, { t: "gone", id: c.id });
}
function getIp(req) {
  if (TRUST_PROXY && req.headers["x-forwarded-for"]) return String(req.headers["x-forwarded-for"]).split(",")[0].trim();
  return req.socket.remoteAddress || "unknown";
}
async function verifyCaptcha(token, ip) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ secret: TS_SECRET, response: token, remoteip: ip }) });
    return !!(await r.json()).success;
  } catch { return false; }
}
function endChat(c) {
  waiting.delete(c);
  const p = c.peer;
  if (p) { p.peer = null; p.state = "idle"; send(p, { t: "left" }); }
  c.peer = null; c.state = "idle";
}
function pair(a, b) {
  waiting.delete(a); waiting.delete(b);
  a.state = b.state = "chat"; a.peer = b; b.peer = a;
  const common = a.interests.filter(i => b.interests.includes(i));
  send(a, { t: "matched", role: "a", common, peer: b.alias });
  send(b, { t: "matched", role: "b", common, peer: a.alias });
}
function match() {
  const now = Date.now();
  for (const a of [...waiting]) {
    if (a.state !== "wait") continue;
    let best = null, bs = -1;
    for (const b of waiting) {
      if (b === a || b.state !== "wait" || a.blocked.has(b.id) || b.blocked.has(a.id)) continue;
      const s = a.interests.filter(i => b.interests.includes(i)).length;
      const flexible = s > 0 || !a.interests.length || !b.interests.length || now - a.since > 6000 || now - b.since > 6000;
      if (flexible && s > bs) { best = b; bs = s; }
    }
    if (best) pair(a, best);
  }
}
function report(c, msg) {
  const p = c.peer; if (!p) return;
  c.blocked.add(p.id); p.blocked.add(c.id);
  const r = reports.get(p.ipHash) || { by: new Set(), ts: Date.now() };
  if (Date.now() - r.ts > 24 * 3600e3) { r.by.clear(); r.ts = Date.now(); }
  r.by.add(c.ipHash); reports.set(p.ipHash, r);
  // Only user-submitted evidence is logged (the reporter chose to share it). Rotate/clear logs per your policy.
  console.log(JSON.stringify({ event: "report", at: new Date().toISOString(), reason: String(msg.reason || "").slice(0, 60), evidence: String(msg.evidence || "").slice(0, 2000) }));
  if (r.by.size >= REPORTS_TO_BAN) { bans.set(p.ipHash, Date.now() + BAN_MS); send(p, { t: "banned" }); p.ws.close(); }
}

wss.on("connection", (ws, req) => {
  if (ORIGINS.length && !ORIGINS.includes(req.headers.origin)) return ws.close(1008, "origin");
  const ip = getIp(req), ipHash = hashIp(ip);
  if ((bans.get(ipHash) || 0) > Date.now()) { ws.send(JSON.stringify({ t: "banned" })); return ws.close(); }
  if ((perIp.get(ipHash) || 0) >= MAX_PER_IP) return ws.close(1013, "too many connections");
  perIp.set(ipHash, (perIp.get(ipHash) || 0) + 1);

  const c = { ws, ipHash, id: crypto.randomBytes(8).toString("hex"), state: "idle", peer: null, interests: [], since: 0,
    blocked: new Set(), tokens: 60, last: Date.now(), strikes: 0, alive: true,
    alias: [crypto.randomInt(12), crypto.randomInt(12)] };
  clients.add(c);
  send(c, { t: "hello", online: clients.size, me: c.alias });
  ws.on("pong", () => { c.alive = true; });

  ws.on("message", async raw => {
    const now = Date.now();
    c.tokens = Math.min(60, c.tokens + (now - c.last) / 1000 * 20); c.last = now;
    if (--c.tokens < 0) { if (++c.strikes > 20) ws.close(1008, "rate"); return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "find":
        if (TS_SECRET && !c.verified) {
          if (c.verifying) return;
          c.verifying = true; const ok = await verifyCaptcha(m.token, ip); c.verifying = false;
          if (!ok) return send(c, { t: "captcha_failed" });
          c.verified = true; send(c, { t: "verified" });
        }
        endChat(c); c.interests = clean(m.interests); c.state = "wait"; c.since = now; waiting.add(c);
        send(c, { t: "waiting" }); match(); break;
      case "next": endChat(c); c.state = "idle"; break;
      case "relay":
        if (c.peer && typeof m.d === "string" && m.d.length <= 48000) send(c.peer, { t: "relay", d: m.d }); break;
      case "join": {
        if (c.room) return;
        const id = String(m.room || "");
        if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return send(c, { t: "roomerr", r: "bad" });
        const set = rooms.get(id) || new Set();
        if (set.size >= MAX_ROOM) return send(c, { t: "roomerr", r: "full" });
        endChat(c); c.room = id; rooms.set(id, set);
        const peers = [...set].map(p => ({ id: p.id }));
        set.add(c);
        send(c, { t: "room", me: c.id, peers });
        for (const p of set) if (p !== c) send(p, { t: "peer", id: c.id });
        break;
      }
      case "rto": {
        if (!c.room || typeof m.d !== "string" || m.d.length > 48000) return;
        for (const p of rooms.get(c.room) || []) if (p.id === m.to) { send(p, { t: "rfrom", from: c.id, d: m.d }); break; }
        break;
      }
      case "rall": {
        if (!c.room || typeof m.d !== "string" || m.d.length > 48000) return;
        for (const p of rooms.get(c.room) || []) if (p !== c) send(p, { t: "rfrom", from: c.id, d: m.d });
        break;
      }
      case "rleave": leaveRoom(c); break;
      case "report": report(c, m); endChat(c); break;
    }
  });
  ws.on("close", () => {
    leaveRoom(c); endChat(c); clients.delete(c);
    const n = (perIp.get(ipHash) || 1) - 1; n ? perIp.set(ipHash, n) : perIp.delete(ipHash);
  });
  ws.on("error", () => {});
});

setInterval(match, 2000);
setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 30000);
setInterval(() => { for (const c of clients) send(c, { t: "online", n: clients.size }); for (const [k, v] of bans) if (v < Date.now()) bans.delete(k); }, 5000);
server.listen(PORT, () => console.log("MaskChat running on port " + PORT));
