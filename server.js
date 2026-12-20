// MaskChat server (by Md Obaydulla · Webora Digital)
//  - Random 1-on-1 matching with opaque, end-to-end encrypted message relay (server sees only ciphertext).
//  - Chat rooms (text + emoji only). Room messages are relayed live through the server, NOT end-to-end encrypted.
//  - Nothing is written to disk and no message history is kept.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === "1";          // set to 1 behind Render/Fly/Railway/nginx
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const MAX_PER_IP = +process.env.MAX_CONN_PER_IP || 5;
const TS_SITE = process.env.TURNSTILE_SITE_KEY || "", TS_SECRET = process.env.TURNSTILE_SECRET || "";   // Cloudflare Turnstile CAPTCHA (optional)
const BAN_MS = 60 * 60 * 1000, REPORTS_TO_BAN = 3;
const MAX_ROOMS = 500, ROOM_MAX = 30;
const SALT = crypto.randomBytes(16).toString("hex");           // IPs are only kept as salted hashes, in memory
const PUB = fs.existsSync(path.join(__dirname, "public")) ? path.join(__dirname, "public") : __dirname;   // works with files in /public or at the top level
const FILES = { "/": "index.html", "/index.html": "index.html", "/app.js": "app.js", "/style.css": "style.css", "/terms": "terms.html", "/terms.html": "terms.html", "/privacy": "privacy.html", "/privacy.html": "privacy.html" };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

const server = http.createServer((req, res) => {
  const host = req.headers.host || "";
  const sec = {
    "Content-Security-Policy": `default-src 'self'; script-src 'self'${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-src ${TS_SITE ? "https://challenges.cloudflare.com" : "'none'"}; style-src 'self'; img-src 'self' data:; connect-src 'self' ws://${host} wss://${host}${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()", "Cross-Origin-Opener-Policy": "same-origin"
  };
  const url = (req.url || "/").split("?")[0];
  if (url === "/health") { res.writeHead(200, sec); return res.end("ok"); }
  if (url === "/config.js") { res.writeHead(200, { ...sec, "Content-Type": TYPES[".js"], "Cache-Control": "no-cache" }); return res.end("window.CFG=" + JSON.stringify({ turnstile: TS_SITE }) + ";"); }
  const f = FILES[url];
  if (!f || req.method !== "GET") { res.writeHead(404, sec); return res.end("Not found"); }
  fs.readFile(path.join(PUB, f), (err, buf) => {
    if (err) { res.writeHead(500, sec); return res.end("Error"); }
    res.writeHead(200, { ...sec, "Content-Type": TYPES[path.extname(f)], "Cache-Control": "no-cache" });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });
const clients = new Set(), waiting = new Set(), perIp = new Map(), bans = new Map(), reports = new Map(), rooms = new Map();
const hashIp = ip => crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 16);
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const clean = a => Array.isArray(a) ? [...new Set(a.map(x => String(x).toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 20)).filter(Boolean))].slice(0, 5) : [];
const label = (s, n) => String(s == null ? "" : s).replace(/[\p{Cc}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, n);
const CODE_CH = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newCode = () => { for (;;) { let s = ""; for (let i = 0; i < 5; i++) s += CODE_CH[crypto.randomInt(CODE_CH.length)]; if (!rooms.has(s)) return s; } };
const sid = c => c.id.slice(0, 6);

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
// CAPTCHA gate (only active when Turnstile keys are configured). Returns true when the client may continue.
async function gate(c, m, ip) {
  if (!TS_SECRET || c.verified) return true;
  if (c.verifying) return false;
  c.verifying = true; const ok = await verifyCaptcha(m.token, ip); c.verifying = false;
  if (!ok) { send(c, { t: "captcha_failed" }); return false; }
  c.verified = true; send(c, { t: "verified" }); return true;
}

// ---------- 1-on-1 ----------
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

// ---------- Rooms ----------
function roomSend(r, o, except) { for (const m of r.members) if (m !== except) send(m, o); }
function roomLeave(c) {
  const r = c.room; if (!r) return;
  r.members.delete(c); c.room = null;
  if (!r.members.size) rooms.delete(r.code);
  else roomSend(r, { t: "rmember", ev: "leave", id: sid(c), nick: c.nick, n: r.members.size });
}
function uniqueNick(r, nick) {
  const used = new Set([...r.members].map(m => m.nick)); let n = nick, i = 2;
  while (used.has(n)) n = nick.slice(0, 17) + " " + i++;
  return n;
}
function roomJoin(c, r, nick) {
  endChat(c); roomLeave(c); c.state = "idle";
  c.nick = uniqueNick(r, nick); c.room = r; r.members.add(c);
  send(c, { t: "rjoined", code: r.code, name: r.name, pub: r.pub, you: sid(c), members: [...r.members].map(m => ({ id: sid(m), nick: m.nick })) });
  roomSend(r, { t: "rmember", ev: "join", id: sid(c), nick: c.nick, n: r.members.size }, c);
}
function roomList() {
  return [...rooms.values()].filter(r => r.pub && r.members.size).sort((a, b) => b.members.size - a.members.size).slice(0, 30)
    .map(r => ({ code: r.code, name: r.name, n: r.members.size }));
}

// ---------- Reports ----------
function reportUser(c, p, msg) {
  c.blocked.add(p.id); p.blocked.add(c.id);
  const r = reports.get(p.ipHash) || { by: new Set(), ts: Date.now() };
  if (Date.now() - r.ts > 24 * 3600e3) { r.by.clear(); r.ts = Date.now(); }
  r.by.add(c.ipHash); reports.set(p.ipHash, r);
  // Only user-submitted evidence is logged (the reporter chose to share it). Rotate/clear logs per your policy.
  console.log(JSON.stringify({ event: "report", at: new Date().toISOString(), where: c.room ? "room" : "chat", reason: String(msg.reason || "").slice(0, 60), evidence: String(msg.evidence || "").slice(0, 2000) }));
  if (r.by.size >= REPORTS_TO_BAN) { bans.set(p.ipHash, Date.now() + BAN_MS); send(p, { t: "banned" }); p.ws.close(); }
}

wss.on("connection", (ws, req) => {
  if (ORIGINS.length && !ORIGINS.includes(req.headers.origin)) return ws.close(1008, "origin");
  const ip = getIp(req), ipHash = hashIp(ip);
  if ((bans.get(ipHash) || 0) > Date.now()) { ws.send(JSON.stringify({ t: "banned" })); return ws.close(); }
  if ((perIp.get(ipHash) || 0) >= MAX_PER_IP) return ws.close(1013, "too many connections");
  perIp.set(ipHash, (perIp.get(ipHash) || 0) + 1);

  const c = { ws, ipHash, id: crypto.randomBytes(8).toString("hex"), state: "idle", peer: null, interests: [], since: 0,
    blocked: new Set(), tokens: 40, last: Date.now(), strikes: 0, alive: true, room: null, nick: "", lastMsg: 0, lastCreate: 0,
    alias: [crypto.randomInt(12), crypto.randomInt(12)] };
  clients.add(c);
  send(c, { t: "hello", online: clients.size, me: c.alias });
  ws.on("pong", () => { c.alive = true; });

  ws.on("message", async raw => {
    const now = Date.now();
    c.tokens = Math.min(40, c.tokens + (now - c.last) / 1000 * 8); c.last = now;
    if (--c.tokens < 0) { if (++c.strikes > 20) ws.close(1008, "rate"); return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "find":
        if (!(await gate(c, m, ip))) return;
        roomLeave(c); endChat(c); c.interests = clean(m.interests); c.state = "wait"; c.since = now; waiting.add(c);
        send(c, { t: "waiting" }); match(); break;
      case "next": endChat(c); c.state = "idle"; break;
      case "relay":
        if (c.peer && typeof m.d === "string" && m.d.length <= 12000) send(c.peer, { t: "relay", d: m.d }); break;
      case "report":
        if (c.peer) reportUser(c, c.peer, m);
        endChat(c); break;
      case "rlist": send(c, { t: "rooms", list: roomList() }); break;
      case "rcreate": {
        if (!(await gate(c, m, ip))) return;
        if (now - c.lastCreate < 8000) return send(c, { t: "rerr", e: "slow" });
        if (rooms.size >= MAX_ROOMS) return send(c, { t: "rerr", e: "busy" });
        c.lastCreate = now;
        const r = { code: newCode(), name: label(m.name, 30) || "Room", pub: !!m.pub, members: new Set() };
        rooms.set(r.code, r); roomJoin(c, r, label(m.nick, 20) || "Guest"); break;
      }
      case "rjoin": {
        if (!(await gate(c, m, ip))) return;
        const code = String(m.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
        const r = rooms.get(code);
        if (!r) return send(c, { t: "rerr", e: "nf" });
        if (c.room === r) return;
        if (r.members.size >= ROOM_MAX) return send(c, { t: "rerr", e: "full" });
        roomJoin(c, r, label(m.nick, 20) || "Guest"); break;
      }
      case "rleave": roomLeave(c); break;
      case "rmsg": {
        if (!c.room || now - c.lastMsg < 350) return;
        const x = typeof m.x === "string" ? m.x.replace(/\p{Cc}/gu, " ").trim().slice(0, 300) : "";
        if (!x) return;
        const mid = id => String(id == null ? "" : id).replace(/[^a-z0-9]/gi, "").slice(0, 10);
        const q = m.r && typeof m.r === "object" ? { i: mid(m.r.i), n: label(m.r.n, 20), x: label(m.r.x, 80) } : null;
        c.lastMsg = now; roomSend(c.room, { t: "rmsg", f: sid(c), nick: c.nick, x, id: mid(m.id), r: q && q.x ? q : null }); break;
      }
      case "rreport": {
        if (!c.room) return;
        const p = [...c.room.members].find(x => sid(x) === m.who);
        if (p && p !== c) reportUser(c, p, m);
        break;
      }
    }
  });
  ws.on("close", () => {
    roomLeave(c); endChat(c); clients.delete(c);
    const n = (perIp.get(ipHash) || 1) - 1; n ? perIp.set(ipHash, n) : perIp.delete(ipHash);
  });
  ws.on("error", () => {});
});

setInterval(match, 2000);
setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 30000);
setInterval(() => { for (const c of clients) send(c, { t: "online", n: clients.size }); for (const [k, v] of bans) if (v < Date.now()) bans.delete(k); }, 5000);
server.listen(PORT, () => console.log("MaskChat running on port " + PORT));
