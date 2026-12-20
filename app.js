"use strict";
const $ = id => document.getElementById(id);
const ADJ = ["Sneaky","Sleepy","Cosmic","Jolly","Brave","Fuzzy","Mystic","Zesty","Chill","Wild","Silly","Lucky"];
const ANI = [["Panda","🐼"],["Fox","🦊"],["Owl","🦉"],["Koala","🐨"],["Tiger","🐯"],["Penguin","🐧"],["Frog","🐸"],["Unicorn","🦄"],["Octopus","🐙"],["Llama","🦙"],["Otter","🦦"],["Dragon","🐲"]];
const PRACTICE = ["Tell me about your day. What was the best part?","What do you do for work or study, and what do you enjoy about it?","Describe your hometown to someone who has never been there.","What are your goals for this year?","What’s a movie or book you’d recommend, and why?","Let’s role-play: you’re ordering food at a restaurant. Who goes first?","Describe a challenge you solved at work. (Business English)","How would you introduce yourself in a job interview?","Teach me one new word today and use it in a sentence.","What’s your favourite way to relax? Explain why."];
const PRESETS = ["english practice","spoken english","business english","ielts","job interview","cricket","bangla adda"];
const GREET = ["আসসালামু আলাইকুম! 💕","Boro vai, kemon achen? 🌸","আপু, ভালো আছেন? 🥰","চলুন আজ একটু English practice করি! ✨","Ek cup cha niye adda dei? ☕","নতুন বন্ধু খুঁজছেন? আমি আছি! 🐱","Hello! Welcome to MaskChat 💗"];
const STARTERS = ["Assalamu alaikum!","Boro vai / Apu, kemon achen?","Cha khaben?","Let’s practise English together"];
const RUN = ["🐈","🐢","🦆","🐸","🐿️","🐰","🧸","🐥","🦋","🐑"];
const LINES = ["Scanning the globe… 🌍","Knocking on a stranger’s door… 🚪","Finding someone fun… 🎈","Shuffling the people… 🎲","Almost there… ✨"];
const CH = 16 * 1024, MAXF = 5 * 1024 * 1024, IMG = ["image/png","image/jpeg","image/gif","image/webp"];
const CFG = window.CFG || {};
let token = null, cfW = null, verified = false, myPub = "", safety = "";
let ws, backoff = 1000, state = "home", interests = [], kp, aes, pending = [], peerAlias, recent = [], typT, lineT, repArmed = false, tSent = 0;
let sentMsgs = new Map(), unseen = [], rxf = new Map();

const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rid = () => b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^A-Za-z0-9]/g, "x");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fsz = n => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
const show = n => { state = n; document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === "s-" + n)); };
const alias = a => ({ name: ADJ[a[0]] + " " + ANI[a[1]][0], emoji: ANI[a[1]][1], hue: (a[0] * 30 + a[1] * 17) % 360 });
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { backoff = 1000; refreshGo(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  ws.onclose = () => {
    verified = false; token = null; if (cfW && window.turnstile) turnstile.reset(cfW); $("cf").hidden = false;
    $("go").disabled = true; $("onl").textContent = "reconnecting…";
    if (state === "find" || state === "chat") toHome("Connection lost. Reconnecting…");
    setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000);
  };
}
function toHome(msg) { clearInterval(lineT); aes = null; show("home"); $("homeMsg").textContent = msg || ""; }

async function handle(m) {
  if (m.t === "hello" || m.t === "online") $("onl").textContent = (m.online || m.n) + " people online now";
  else if (m.t === "verified") { verified = true; $("cf").hidden = true; }
  else if (m.t === "captcha_failed") { token = null; if (cfW && window.turnstile) turnstile.reset(cfW); toHome("Verification failed. Please try again."); refreshGo(); }
  else if (m.t === "waiting") { show("find"); let n = 0; $("fs").textContent = LINES[0]; clearInterval(lineT);
    lineT = setInterval(() => { n++; $("fs").textContent = n > 8 ? "Still searching… more people join every minute. Invite a friend! 💌" : LINES[n % LINES.length]; }, 2500); }
  else if (m.t === "matched") await startChat(m);
  else if (m.t === "relay") await onRelay(m.d);
  else if (m.t === "left") { sys(alias(peerAlias).name + " left the chat 👋"); $("pst").textContent = "● left"; $("t").disabled = true; $("typ").hidden = true; aes = null; }
  else if (m.t === "banned") toHome("You have been temporarily blocked after repeated reports.");
}
async function startChat(m) {
  clearInterval(lineT); aes = null; pending = []; recent = []; sentMsgs = new Map(); unseen = []; rxf = new Map();
  peerAlias = m.peer; repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost";
  const p = alias(peerAlias);
  $("pav").textContent = p.emoji; $("pav").style.background = "hsl(" + p.hue + " 70% 85%)";
  $("pn").textContent = p.name; $("pst").textContent = "● securing chat…"; $("log").textContent = ""; $("nm").hidden = true; $("t").disabled = true;
  sys("You’re connected with " + p.name + " " + p.emoji + ". Say hi! 👋");
  sys("Try: Assalamu alaikum! Boro vai / Apu, kemon achen? 🌸");
  if (m.common && m.common.length) sys("You both like: " + m.common.join(", ") + " 🎯");
  show("chat");
  kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
  const jwk = await crypto.subtle.exportKey("jwk", kp.publicKey); myPub = jwk.x + "." + jwk.y; safety = "";
  send({ t: "relay", d: JSON.stringify({ k: "key", pub: jwk }) });
}
async function onRelay(d) {
  let o; try { o = JSON.parse(d); } catch { return; }
  if (o.k === "key" && !aes) {
    try {
      if (!o.pub || typeof o.pub.x !== "string" || typeof o.pub.y !== "string") return;
      const pub = await crypto.subtle.importKey("jwk", o.pub, { name: "ECDH", namedCurve: "P-256" }, false, []);
      aes = await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, kp.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      safety = await safetyCode(myPub, o.pub.x + "." + o.pub.y);
      $("pst").textContent = "● encrypted 🔐"; $("t").disabled = false; $("t").focus();
      for (const x of pending) await enc(x); pending = [];
    } catch { sys("Could not secure this chat. Press Next."); }
  } else if (o.k === "e" && aes) {
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, aes, unb64(o.ct));
      const x = JSON.parse(new TextDecoder().decode(pt));
      if (x.k === "msg") { addMsg(String(x.x).slice(0, 500), false); recent.push(String(x.x).slice(0, 200)); recent = recent.slice(-10); $("typ").hidden = true; if (x.id) { unseen.push(String(x.id).slice(0, 30)); markSeen(); } }
      else if (x.k === "typing") { runner(); $("typ").hidden = false; clearTimeout(typT); typT = setTimeout(() => $("typ").hidden = true, 2500); }
      else if (x.k === "name") sys(alias(peerAlias).name + " shared their name: " + String(x.x).slice(0, 30) + " 🪪");
      else if (x.k === "seen" && Array.isArray(x.ids)) x.ids.slice(0, 100).forEach(id => { const st = sentMsgs.get(String(id)); if (st) { st.textContent = "✓✓ Seen"; st.classList.add("seen"); } });
      else if (x.k === "fs" || x.k === "fc" || x.k === "fe") rxFile(x);
    } catch {}
  }
}
async function enc(obj) {
  if (!aes) { pending.push(obj); return; }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(JSON.stringify(obj)));
  send({ t: "relay", d: JSON.stringify({ k: "e", iv: b64(iv), ct: b64(ct) }) });
}
function sys(t) { const d = document.createElement("div"); d.className = "sys"; d.textContent = t; $("log").append(d); $("log").scrollTop = 1e9; }
function addMsg(t, me, id) {
  const d = document.createElement("div"); d.className = "m" + (me ? " me" : "");
  const p = document.createElement("span"); p.textContent = t; d.append(p);
  if (me) { const st = document.createElement("small"); st.className = "st"; st.textContent = "✓ Sent"; d.append(st); if (id) sentMsgs.set(id, st); }
  $("log").append(d); $("log").scrollTop = 1e9; return d;
}
// "Seen" receipts: sent back once the message is visible on screen
function markSeen() {
  if (!unseen.length || !aes || state !== "chat" || document.visibilityState !== "visible") return;
  enc({ k: "seen", ids: unseen.slice(0, 100) }); unseen = [];
}
document.addEventListener("visibilitychange", markSeen); addEventListener("focus", markSeen);

// ---------- File sharing (end-to-end encrypted, max 5 MB) ----------
async function sendFile(f) {
  if (!aes) return;
  if (f.size > MAXF) { sys("File too large (max 5 MB)."); return; }
  const id = rid(), name = f.name.slice(0, 100), buf = new Uint8Array(await f.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CH));
  const el = addMsg("📎 " + name + " (" + fsz(f.size) + ")", true, id);
  if (IMG.includes(f.type)) { const im = document.createElement("img"); im.className = "pic"; im.src = URL.createObjectURL(f); el.prepend(im); }
  await enc({ k: "fs", id, name, size: f.size, type: f.type, n });
  for (let i = 0; i < n; i++) {
    if (!aes) return;
    await enc({ k: "fc", id, i, x: b64(buf.subarray(i * CH, (i + 1) * CH)) });
    el.lastChild.previousSibling.textContent = "📎 " + name + " — sending " + Math.round((i + 1) / n * 100) + "%";
    await sleep(55);
  }
  await enc({ k: "fe", id }); el.lastChild.previousSibling.textContent = "📎 " + name + " (" + fsz(f.size) + ")";
}
function rxFile(x) {
  const id = String(x.id);
  if (x.k === "fs") {
    const n = +x.n, size = +x.size;
    if (!(n > 0 && n <= Math.ceil(MAXF / CH) + 1 && size >= 0 && size <= MAXF)) return;
    const name = String(x.name).slice(0, 100) || "file";
    rxf.set(id, { name, size, type: String(x.type), n, chunks: [], got: 0, el: addMsg("📎 Receiving " + name + "…", false) });
  } else if (x.k === "fc") {
    const f = rxf.get(id); if (!f || !(x.i >= 0 && x.i < f.n) || f.chunks[x.i] || typeof x.x !== "string") return;
    f.chunks[x.i] = unb64(x.x); f.got++;
  } else if (x.k === "fe") {
    const f = rxf.get(id); if (!f) return; rxf.delete(id);
    const total = f.chunks.reduce((a, c) => a + (c ? c.length : 0), 0);
    if (f.got !== f.n || total !== f.size) { f.el.firstChild.textContent = "⚠️ File failed to arrive: " + f.name; return; }
    const img = IMG.includes(f.type), url = URL.createObjectURL(new Blob(f.chunks, { type: img ? f.type : "application/octet-stream" }));
    f.el.textContent = "";
    if (img) { const im = document.createElement("img"); im.className = "pic"; im.src = url; f.el.append(im); }
    const a = document.createElement("a"); a.href = url; a.download = f.name.replace(/[\\/:*?"<>|]/g, "_"); a.textContent = "⬇ " + f.name + " (" + fsz(f.size) + ")"; f.el.append(a);
    const w = document.createElement("small"); w.className = "st"; w.textContent = "Only open files you trust."; f.el.append(w);
    unseen.push(id.slice(0, 30)); markSeen();
  }
}

async function safetyCode(a, b) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([a, b].sort().join("|"))));
  const g = []; for (let i = 0; i < 5; i++) g.push(String(((h[i * 3] << 16) | (h[i * 3 + 1] << 8) | h[i * 3 + 2]) % 100000).padStart(5, "0"));
  return g.join(" ");
}
function refreshGo() { $("go").disabled = !($("age").checked && ws && ws.readyState === 1 && (!CFG.turnstile || verified || token)); }
function find() {
  if (!$("age").checked || (CFG.turnstile && !verified && !token)) return;
  send({ t: "find", interests, token }); token = null;
}
function initCaptcha() {
  if (!CFG.turnstile) return;
  window.onTs = () => { cfW = turnstile.render("#cf", { sitekey: CFG.turnstile, callback: t => { token = t; refreshGo(); }, "expired-callback": () => { token = null; refreshGo(); }, "error-callback": () => { token = null; refreshGo(); } }); };
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTs"; s.async = true; document.head.append(s);
}

// ---------- Home: topics ----------
function addInterest(v) { v = v.trim().toLowerCase().slice(0, 20); if (v && interests.length < 5 && !interests.includes(v)) { interests.push(v); drawChips(); } }
function drawChips() {
  $("chips").textContent = ""; interests.forEach((i, n) => { const s = document.createElement("span"); s.textContent = i + " ✕"; s.onclick = () => { interests.splice(n, 1); drawChips(); }; $("chips").append(s); });
  document.querySelectorAll("#presets button").forEach(b => b.classList.toggle("on", interests.includes(b.textContent)));
}
PRESETS.forEach(p => { const b = document.createElement("button"); b.className = "ghost pre"; b.textContent = p; b.onclick = () => { const i = interests.indexOf(p); if (i >= 0) interests.splice(i, 1); else addInterest(p); drawChips(); }; $("presets").append(b); });
$("int").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addInterest($("int").value); $("int").value = ""; } };
$("age").onchange = refreshGo;
$("go").onclick = find; $("next").onclick = () => { send({ t: "next" }); find(); };
$("cancel").onclick = () => { send({ t: "next" }); toHome(); };
$("sc").onclick = () => { if (!safety) { sys("Safety code isn’t ready yet."); return; } sys("🔐 Safety code: " + safety + ". Compare it with your partner through a different channel, outside this chat. If it matches, nobody is intercepting your messages."); };

// ---------- Chat controls ----------
$("f").onsubmit = e => { e.preventDefault(); const v = $("t").value.trim(); if (!v || $("t").disabled) return; $("t").value = ""; const id = rid(); addMsg(v, true, id); enc({ k: "msg", id, x: v.slice(0, 500) }); };
$("t").oninput = () => { if (Date.now() - lastRun > 900) { lastRun = Date.now(); if (Math.random() < .7) runner(); } if (aes && Date.now() - tSent > 2000) { tSent = Date.now(); enc({ k: "typing" }); } };
$("rev").onclick = () => { $("nm").hidden = !$("nm").hidden; if (!$("nm").hidden) $("rn").focus(); };
$("rs").onclick = () => { const n = $("rn").value.trim().slice(0, 30); if (!n || !aes) return; enc({ k: "name", x: n }); sys("You shared your name: " + n); $("rn").value = ""; $("nm").hidden = true; };
$("rep").onclick = () => {
  if (!repArmed) { repArmed = true; $("rep").textContent = "Confirm"; $("rep").className = "warn"; setTimeout(() => { if (repArmed) { repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost"; } }, 4000); return; }
  send({ t: "report", reason: "abuse", evidence: recent.join(" | ") }); repArmed = false; find();
};
$("fi").onchange = () => { const f = $("fi").files[0]; $("fi").value = ""; if (f) sendFile(f); };
const mkBtn = (l, f) => { const b = document.createElement("button"); b.className = "ghost"; b.textContent = l; b.onclick = f; return b; };
$("tools").append(mkBtn("📎 File", () => { if (aes) $("fi").click(); }), mkBtn("💡 Practice topic", () => { $("t").value = PRACTICE[Math.random() * PRACTICE.length | 0]; $("t").focus(); }),
  ...STARTERS.map(t => mkBtn(t, () => { if (aes) { const id = rid(); addMsg(t, true, id); enc({ k: "msg", id, x: t }); } })));

// ---------- Fun: little animals run across the chat while someone types ----------
let lastRun = 0;
function runner() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || state !== "chat") return;
  const d = document.createElement("span"); d.className = "runner" + (Math.random() < .5 ? " rev" : ""); d.textContent = RUN[Math.random() * RUN.length | 0];
  d.style.top = (8 + Math.random() * 72) + "%"; d.style.animationDuration = (3 + Math.random() * 3).toFixed(1) + "s, .45s";
  $("logwrap").append(d); d.onanimationend = e => { if (e.animationName.startsWith("run")) d.remove(); };
}
// Cat greeting on the home page
let gi = 0; setInterval(() => { if (state !== "home") return; gi = (gi + 1) % GREET.length; const b = $("bub"); b.textContent = GREET[gi]; b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }, 3800);

// ---------- Meetings (scheduling lives in the link + this device; nothing is stored on the server) ----------
const u64 = a => b64(a).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const isoZ = d => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, "");
let cur = null;
function mkLink(title, start) { return location.origin + "/meet.html#" + new URLSearchParams({ r: u64(rnd(9)), k: u64(rnd(32)), t: title || "Meeting", s: String(start || 0) }); }
function getList() { try { return JSON.parse(localStorage.getItem("mc_meetings") || "[]"); } catch { return []; } }
function saveList(l) { try { localStorage.setItem("mc_meetings", JSON.stringify(l.slice(-30))); } catch {} }
function when(s) { return s ? new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Instant meeting"; }
function drawList() {
  const l = getList().sort((a, b) => a.s - b.s); $("mlistbox").hidden = !l.length; $("mlist").textContent = "";
  l.forEach(m => {
    const r = document.createElement("div"); r.className = "mrow";
    const t = document.createElement("span"); t.textContent = m.t + " · " + when(m.s);
    const j = document.createElement("button"); j.textContent = "Join"; j.onclick = () => { location.href = m.l; };
    const c = document.createElement("button"); c.className = "ghost"; c.textContent = "Copy"; c.onclick = () => copy(m.l, c);
    const x = document.createElement("button"); x.className = "ghost"; x.textContent = "✕"; x.onclick = () => { saveList(getList().filter(q => q.l !== m.l)); drawList(); };
    r.append(t, j, c, x); $("mlist").append(r);
  });
}
function copy(text, btn) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { const o = btn.textContent; btn.textContent = "Copied ✓"; setTimeout(() => btn.textContent = o, 1500); }).catch(() => { $("mrl").select(); }); }
function createMeeting(title, start) {
  const l = mkLink(title, start); cur = { t: title || "Meeting", s: start || 0, l };
  saveList([...getList(), cur]); drawList(); return cur;
}
$("msched").onclick = () => { show("meet"); drawList(); };
$("mback").onclick = () => show("home");
$("mnow").onclick = () => { location.href = createMeeting("Instant meeting", 0).l; };
$("mcreate").onclick = () => {
  const t = $("mtitle").value.trim().slice(0, 80) || "Meeting", w = $("mwhen").value ? new Date($("mwhen").value).getTime() : 0;
  const m = createMeeting(t, w); $("mres").hidden = false; $("mrt").textContent = m.t; $("mrw").textContent = when(m.s); $("mrl").value = m.l;
  const s = m.s || Date.now(); $("mgc").href = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(m.t) + "&dates=" + isoZ(s) + "/" + isoZ(s + 3600000) + "&details=" + encodeURIComponent("Join: " + m.l);
};
$("mcopy").onclick = () => copy($("mrl").value, $("mcopy"));
$("mjoin").onclick = () => { if (cur) location.href = cur.l; };
$("mics").onclick = () => {
  if (!cur) return; const s = cur.s || Date.now(), esc = t => String(t).replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MaskChat//EN","BEGIN:VEVENT","UID:" + u64(rnd(8)) + "@maskchat","DTSTAMP:" + isoZ(Date.now()),"DTSTART:" + isoZ(s),"DTEND:" + isoZ(s + 3600000),"SUMMARY:" + esc(cur.t),"DESCRIPTION:" + esc("Join: " + cur.l),"URL:" + cur.l,"END:VEVENT","END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "meeting.ics"; a.click();
};
$("mgo").onclick = () => {
  try { const u = new URL($("mlink").value.trim()); if (u.origin === location.origin && u.pathname.startsWith("/meet") && u.hash.includes("r=")) { location.href = u.href; return; } } catch {}
  $("mlink").value = ""; $("mlink").placeholder = "That doesn’t look like a meeting link";
};
initCaptcha();
connect();
