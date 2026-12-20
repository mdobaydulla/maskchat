// MaskChat server v2: accounts, Pro subscription (Stripe), scheduled meetings, random matching,
// and an opaque E2E-encrypted relay (chat, files, video-call signalling). Video/audio is peer-to-peer (WebRTC).
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const MAX_PER_IP = +process.env.MAX_CONN_PER_IP || 5;
const TS_SITE = process.env.TURNSTILE_SITE_KEY || "", TS_SECRET = process.env.TURNSTILE_SECRET || "";
const TURN_SECRET = process.env.TURN_SECRET || "";            // coturn static-auth-secret => short-lived credentials
const TURN_URL = process.env.TURN_URL || "", TURN_USER = process.env.TURN_USER || "", TURN_PASS = process.env.TURN_PASS || "", FORCE_RELAY = process.env.FORCE_RELAY === "1";
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "", STRIPE_WH = process.env.STRIPE_WEBHOOK_SECRET || "", DEV_PRO = process.env.DEV_PRO === "1" && process.env.NODE_ENV !== "production";
const PRICE_CENTS = +process.env.PRO_PRICE_CENTS || 2000;       // $20.00 / month
const PUBLIC_URL = process.env.PUBLIC_URL || "";                // e.g. https://maskchat.example.com (needed for Stripe redirects)
const FREE_CAP = 6e6, PRO_CAP = 60e6;                           // relayed bytes per person per chat => ~2 MB / ~25 MB files
const BAN_MS = 60 * 60 * 1000, REPORTS_TO_BAN = 3;
const SALT = crypto.randomBytes(16).toString("hex");
const PUB = fs.existsSync(path.join(__dirname, "public")) ? path.join(__dirname, "public") : __dirname;
const FILES = { "/": "index.html", "/index.html": "index.html", "/app.js": "app.js", "/style.css": "style.css", "/terms": "terms.html", "/terms.html": "terms.html", "/privacy": "privacy.html", "/privacy.html": "privacy.html" };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

// ---------- tiny JSON database (users, sessions, meetings). Use a persistent disk or swap for Postgres in production. ----------
const DB_FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");
let db = { users: {}, sessions: {}, meetings: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, "utf8")) }; } catch {}
let dirty = false; const save = () => { dirty = true; };
const flush = () => { if (!dirty) return; dirty = false; try { fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db)); fs.renameSync(DB_FILE + ".tmp", DB_FILE); } catch (e) { console.error("save failed", e.message); } };
setInterval(flush, 2000);
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { flush(); process.exit(0); });

const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const scrypt = require("util").promisify(crypto.scrypt);
const pwHash = async (pw, salt) => (await scrypt(pw, salt, 32)).toString("hex");
process.on("unhandledRejection", e => console.error("unhandled", e && e.message));
process.on("uncaughtException", e => console.error("uncaught", e && e.message));
const isPro = u => !!u && (u.proUntil || 0) > Date.now();
const pubUser = u => ({ name: u.name, email: u.email, pro: isPro(u), proUntil: u.proUntil || 0, billing: !!u.customer });
function userByToken(t) { if (typeof t !== "string" || !t) return null; const s = db.sessions[sha(t)]; return s && s.exp > Date.now() ? db.users[s.email] || null : null; }
function newSession(u) { const t = crypto.randomBytes(32).toString("hex"); db.sessions[sha(t)] = { email: u.email, exp: Date.now() + 30 * 864e5 }; save(); return t; }
const tries = new Map();
function limited(k) { const now = Date.now(); let t = tries.get(k); if (!t || now - t.ts > 15 * 60e3) t = { n: 0, ts: now }; t.n++; tries.set(k, t); return t.n > 10; }

// ---------- Stripe (plain REST, no SDK) ----------
function form(o, pre = "", out = new URLSearchParams()) { for (const k in o) { const key = pre ? pre + "[" + k + "]" : k, v = o[k]; if (v && typeof v === "object") form(v, key, out); else if (v !== undefined) out.append(key, String(v)); } return out; }
async function stripe(p, params) {
  const r = await fetch("https://api.stripe.com/v1/" + p, { method: "POST", headers: { Authorization: "Bearer " + STRIPE_KEY, "content-type": "application/x-www-form-urlencoded" }, body: form(params) });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || "stripe error"); return j;
}
function webhook(req, raw, out) {
  const parts = String(req.headers["stripe-signature"] || "").split(",").map(x => x.split("="));
  const t = (parts.find(x => x[0] === "t") || [])[1], v1 = parts.filter(x => x[0] === "v1").map(x => x[1]);
  if (!STRIPE_WH || !t || Math.abs(Date.now() / 1000 - t) > 300) return out(400, { error: "bad" });
  const exp = crypto.createHmac("sha256", STRIPE_WH).update(t + "." + raw).digest("hex");
  if (!v1.some(v => v && v.length === exp.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(exp)))) return out(400, { error: "bad" });
  let ev; try { ev = JSON.parse(raw); } catch { return out(400, {}); }
  const o = (ev.data && ev.data.object) || {};
  if (ev.type === "checkout.session.completed") { const u = db.users[String(o.client_reference_id || "")]; if (u && o.customer) { u.customer = o.customer; save(); } }
  else if (/^customer\.subscription\.(created|updated|deleted)$/.test(ev.type)) {
    const u = db.users[String((o.metadata && o.metadata.email) || "")] || Object.values(db.users).find(x => x.customer && x.customer === o.customer);
    if (u) {
      const it = o.items && o.items.data && o.items.data[0];
      const end = ((o.current_period_end || (it && it.current_period_end) || 0) * 1000) || Date.now() + 32 * 864e5;
      if (o.customer) u.customer = o.customer;
      if (o.status === "active" || o.status === "trialing") u.proUntil = end; else if (o.status !== "past_due") u.proUntil = 0;
      save();
    }
  }
  out(200, { ok: true });
}

// ---------- HTTP API ----------
const readBody = req => new Promise((ok, no) => { const a = []; let n = 0; req.on("data", d => { n += d.length; if (n > 20000) { req.destroy(); return no(); } a.push(d); }); req.on("end", () => ok(Buffer.concat(a))); req.on("error", no); });
const WIN_BEFORE = 10 * 60e3, WIN_AFTER = 60 * 60e3;
async function api(req, res, url, sec) {
  const out = (code, o) => { res.writeHead(code, { ...sec, "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
  const raw = req.method === "POST" ? await readBody(req) : Buffer.alloc(0);
  const route = req.method + " " + url;
  if (route === "POST /api/webhook") return webhook(req, raw, out);
  let b = {}; try { b = JSON.parse(raw.toString() || "{}"); } catch {}
  const ipHash = hashIp(getIp(req));
  const user = userByToken(String(req.headers.authorization || "").replace(/^Bearer /, ""));
  const base = PUBLIC_URL || "http://" + req.headers.host;
  switch (route) {
    case "POST /api/signup": {
      if (limited(ipHash)) return out(429, { error: "Too many attempts. Try again later." });
      const email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || ""), name = String(b.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 30);
      if (!/^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$/.test(email)) return out(400, { error: "Enter a valid email." });
      if (pw.length < 8 || pw.length > 100) return out(400, { error: "Password must be 8–100 characters." });
      if (name.length < 2) return out(400, { error: "Enter your name (2+ characters)." });
      if (b.age18 !== true) return out(400, { error: "Confirm you are 18+ and accept the Terms." });
      if (db.users[email]) return out(409, { error: "This email is already registered. Log in instead." });
      const salt = crypto.randomBytes(16).toString("hex");
      const u = db.users[email] = { email, name, salt, hash: await pwHash(pw, salt), created: Date.now(), proUntil: 0 };
      return out(200, { token: newSession(u), user: pubUser(u) });
    }
    case "POST /api/login": {
      if (limited(ipHash)) return out(429, { error: "Too many attempts. Try again later." });
      const u = db.users[String(b.email || "").trim().toLowerCase()];
      const h = await pwHash(String(b.password || "").slice(0, 100), u ? u.salt : "0".repeat(32));
      if (!u || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(u.hash))) return out(401, { error: "Wrong email or password." });
      return out(200, { token: newSession(u), user: pubUser(u) });
    }
    case "GET /api/turn": {
      if (!user) return out(401, { error: "login" });
      if (!TURN_URL) return out(200, { turn: null });
      const urls = TURN_URL.split(",").map(x => x.trim());
      if (TURN_SECRET) { const username = (Math.floor(Date.now() / 1000) + 6 * 3600) + ":" + sha(user.email).slice(0, 12); return out(200, { turn: { urls, username, credential: crypto.createHmac("sha1", TURN_SECRET).update(username).digest("base64") } }); }
      return out(200, { turn: { urls, username: TURN_USER, credential: TURN_PASS } });
    }
    case "POST /api/delete-account": {
      if (!user) return out(401, { error: "login" });
      if (isPro(user) && user.customer) return out(400, { error: "Cancel your subscription first (Manage subscription), then delete your account." });
      delete db.users[user.email];
      for (const [k, v] of Object.entries(db.sessions)) if (v.email === user.email) delete db.sessions[k];
      for (const [k, v] of Object.entries(db.meetings)) if (v.owner === user.email) delete db.meetings[k];
      save(); return out(200, { ok: true });
    }
    case "POST /api/logout": { const t = String(req.headers.authorization || "").replace(/^Bearer /, ""); delete db.sessions[sha(t)]; save(); return out(200, { ok: true }); }
    case "GET /api/me": return user ? out(200, pubUser(user)) : out(401, { error: "login" });
    case "GET /api/meetings": {
      if (!user) return out(401, { error: "login" });
      const list = Object.values(db.meetings).filter(m => m.owner === user.email && m.start + m.mins * 6e4 + WIN_AFTER > Date.now()).sort((a, c) => a.start - c.start);
      return out(200, { meetings: list.map(({ code, title, start, mins }) => ({ code, title, start, mins })) });
    }
    case "POST /api/meetings": {
      if (!user) return out(401, { error: "login" });
      if (!isPro(user)) return out(402, { error: "Scheduling is a Pro feature." });
      const title = String(b.title || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80), start = +b.start, mins = +b.mins;
      if (!title || !(start > Date.now() - 6e4 && start < Date.now() + 365 * 864e5) || ![15, 30, 45, 60, 90, 120].includes(mins)) return out(400, { error: "Check the title, date and duration." });
      if (Object.values(db.meetings).filter(m => m.owner === user.email).length >= 100) return out(400, { error: "Too many meetings. Delete old ones first." });
      const code = crypto.randomBytes(6).toString("hex");
      db.meetings[code] = { code, owner: user.email, title, start, mins }; save();
      return out(200, { code });
    }
    case "POST /api/meetings/delete": {
      const m = db.meetings[String(b.code || "")];
      if (!user || !m || m.owner !== user.email) return out(404, { error: "Not found." });
      delete db.meetings[m.code]; save(); return out(200, { ok: true });
    }
    case "POST /api/checkout": {
      if (!user) return out(401, { error: "login" });
      if (!STRIPE_KEY) {
        if (DEV_PRO) { user.proUntil = Date.now() + 30 * 864e5; save(); return out(200, { url: "/?paid=1" }); }
        return out(503, { error: "Payments are not set up yet." });
      }
      try {
        const s = await stripe("checkout/sessions", { mode: "subscription", client_reference_id: user.email, ...(user.customer ? { customer: user.customer } : { customer_email: user.email }),
          success_url: base + "/?paid=1", cancel_url: base + "/", subscription_data: { metadata: { email: user.email } },
          line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: PRICE_CENTS, recurring: { interval: "month" }, product_data: { name: "MaskChat Pro" } } } } });
        return out(200, { url: s.url });
      } catch (e) { console.error("checkout", e.message); return out(502, { error: "Could not start checkout. Try again." }); }
    }
    case "POST /api/portal": {
      if (!user || !user.customer || !STRIPE_KEY) return out(400, { error: "No subscription to manage." });
      try { return out(200, { url: (await stripe("billing_portal/sessions", { customer: user.customer, return_url: base + "/" })).url }); }
      catch (e) { console.error("portal", e.message); return out(502, { error: "Could not open billing." }); }
    }
  }
  out(404, { error: "Not found" });
}

const server = http.createServer((req, res) => {
  const host = req.headers.host || "";
  const sec = {
    "Content-Security-Policy": `default-src 'self'; script-src 'self'${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-src ${TS_SITE ? "https://challenges.cloudflare.com" : "'none'"}; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws://${host} wss://${host}${TS_SITE ? " https://challenges.cloudflare.com" : ""}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Permissions-Policy": "camera=(self), microphone=(self), display-capture=(self), geolocation=()", "Cross-Origin-Opener-Policy": "same-origin"
  };
  const url = (req.url || "/").split("?")[0];
  if (url === "/health") { res.writeHead(200, sec); return res.end("ok"); }
  if (url.startsWith("/api/")) return api(req, res, url, sec).catch(() => { if (!res.headersSent) res.writeHead(400, sec); res.end("error"); });
  if (url === "/config.js") { res.writeHead(200, { ...sec, "Content-Type": TYPES[".js"], "Cache-Control": "no-cache" }); return res.end("window.CFG=" + JSON.stringify({ turnstile: TS_SITE, relay: FORCE_RELAY, price: PRICE_CENTS / 100 }) + ";"); }
  const f = /^\/m\/[a-f0-9]{12}$/.test(url) ? "index.html" : FILES[url];
  if (!f || req.method !== "GET") { res.writeHead(404, sec); return res.end("Not found"); }
  fs.readFile(path.join(PUB, f), (err, buf) => {
    if (err) { res.writeHead(500, sec); return res.end("Error"); }
    res.writeHead(200, { ...sec, "Content-Type": TYPES[path.extname(f)], "Cache-Control": "no-cache" });
    res.end(buf);
  });
});

// ---------- WebSocket: matching, rooms, relay ----------
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 32 * 1024 });
const clients = new Set(), waiting = new Set(), perIp = new Map(), bans = new Map(), reports = new Map(), rooms = new Map();
const hashIp = ip => crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 16);
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const clean = a => Array.isArray(a) ? [...new Set(a.map(x => String(x).toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 20)).filter(Boolean))].slice(0, 5) : [];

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
  if (c.room) { const s = rooms.get(c.room); if (s) { s.delete(c); if (!s.size) rooms.delete(c.room); } c.room = null; }
  const p = c.peer;
  if (p) { p.peer = null; p.state = p.room ? "room" : "idle"; send(p, { t: "left" }); }
  c.peer = null; c.state = "idle";
}
function pair(a, b, room) {
  waiting.delete(a); waiting.delete(b);
  a.state = b.state = "chat"; a.peer = b; b.peer = a; a.bytes = b.bytes = 0;
  const common = room ? [] : a.interests.filter(i => b.interests.includes(i));
  send(a, { t: "matched", role: "a", common, peer: b.u.name, room: room || "" });
  send(b, { t: "matched", role: "b", common, peer: a.u.name, room: room || "" });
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
  console.log(JSON.stringify({ event: "report", at: new Date().toISOString(), reason: String(msg.reason || "").slice(0, 60), evidence: String(msg.evidence || "").slice(0, 2000) }));
  if (r.by.size >= REPORTS_TO_BAN) { bans.set(p.ipHash, Date.now() + BAN_MS); send(p, { t: "banned" }); p.ws.close(); }
}

wss.on("connection", (ws, req) => {
  if (ORIGINS.length && !ORIGINS.includes(req.headers.origin)) return ws.close(1008, "origin");
  const ip = getIp(req), ipHash = hashIp(ip);
  if ((bans.get(ipHash) || 0) > Date.now()) { ws.send(JSON.stringify({ t: "banned" })); return ws.close(); }
  if ((perIp.get(ipHash) || 0) >= MAX_PER_IP) return ws.close(1013, "too many connections");
  perIp.set(ipHash, (perIp.get(ipHash) || 0) + 1);

  const c = { ws, ipHash, id: crypto.randomBytes(8).toString("hex"), state: "idle", peer: null, u: null, room: null, bytes: 0, interests: [], since: 0,
    blocked: new Set(), tokens: 80, last: Date.now(), strikes: 0, alive: true };
  clients.add(c);
  send(c, { t: "hello", online: clients.size });
  ws.on("pong", () => { c.alive = true; });

  ws.on("message", async raw => {
    const now = Date.now();
    c.tokens = Math.min(80, c.tokens + (now - c.last) / 1000 * 40); c.last = now;   // generous: file chunks are relayed too
    if (--c.tokens < 0) { if (++c.strikes > 20) ws.close(1008, "rate"); return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "auth": {
        const u = userByToken(m.token);
        if (!u) { endChat(c); c.u = null; return send(c, { t: "needlogin" }); }
        c.u = u; send(c, { t: "me", name: u.name, pro: isPro(u) }); break;
      }
      case "find":
        if (!c.u) return send(c, { t: "needlogin" });
        if (TS_SECRET && !c.verified) {
          if (c.verifying) return;
          c.verifying = true; const ok = await verifyCaptcha(m.token, ip); c.verifying = false;
          if (!ok) return send(c, { t: "captcha_failed" });
          c.verified = true; send(c, { t: "verified" });
        }
        endChat(c); c.interests = clean(m.interests); c.state = "wait"; c.since = now; waiting.add(c);
        send(c, { t: "waiting" }); match(); break;
      case "join": {
        if (!c.u) return send(c, { t: "needlogin" });
        const mt = db.meetings[String(m.code || "")];
        if (!mt) return send(c, { t: "joinerr", e: "nf" });
        if (now < mt.start - WIN_BEFORE) return send(c, { t: "joinerr", e: "early", start: mt.start });
        if (now > mt.start + mt.mins * 6e4 + WIN_AFTER) return send(c, { t: "joinerr", e: "over" });
        endChat(c);
        const set = rooms.get(mt.code) || new Set(); for (const x of set) if (x.ws.readyState !== 1) set.delete(x);
        if (set.size >= 2) return send(c, { t: "joinerr", e: "full" });
        set.add(c); rooms.set(mt.code, set); c.room = mt.code; c.state = "room";
        if (set.size === 2) { const [a, b] = [...set]; pair(a, b, mt.title); }
        else send(c, { t: "roomwait", title: mt.title });
        break;
      }
      case "next": endChat(c); c.state = "idle"; break;
      case "relay":
        if (c.peer && typeof m.d === "string" && m.d.length <= 30000) {
          c.bytes += m.d.length;
          if (c.bytes <= (isPro(c.u) ? PRO_CAP : FREE_CAP)) send(c.peer, { t: "relay", d: m.d });
        } break;
      case "report": report(c, m); endChat(c); break;
    }
  });
  ws.on("close", () => {
    endChat(c); clients.delete(c);
    const n = (perIp.get(ipHash) || 1) - 1; n ? perIp.set(ipHash, n) : perIp.delete(ipHash);
  });
  ws.on("error", () => {});
});

setInterval(match, 2000);
setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 30000);
setInterval(() => {
  for (const c of clients) send(c, { t: "online", n: clients.size });
  const now = Date.now();
  for (const [k, v] of bans) if (v < now) bans.delete(k);
  for (const [k, v] of tries) if (now - v.ts > 15 * 60e3) tries.delete(k);
  for (const [k, v] of Object.entries(db.sessions)) if (v.exp < now) { delete db.sessions[k]; save(); }
}, 5000);
server.listen(PORT, () => console.log("MaskChat running on port " + PORT));
