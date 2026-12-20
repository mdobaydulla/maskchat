"use strict";
const $ = id => document.getElementById(id);
const ADJ = ["Sneaky","Sleepy","Cosmic","Jolly","Brave","Fuzzy","Mystic","Zesty","Chill","Wild","Silly","Lucky"];
const ANI = [["Panda","🐼"],["Fox","🦊"],["Owl","🦉"],["Koala","🐨"],["Goru","🐮"],["Penguin","🐧"],["Frog","🐸"],["Unicorn","🦄"],["Otter","🦦"],["Goru","🐄"],["Bunny","🐰"],["Duck","🦆"]];
const PRACTICE = ["Tell me about your day. What was the best part?","What do you do for work or study, and what do you enjoy about it?","Describe your hometown to someone who has never been there.","What are your goals for this year?","What’s a movie or book you’d recommend, and why?","Let’s role-play: you’re ordering food at a restaurant. Who goes first?","How would you introduce yourself in a job interview?","Teach me one new word today and use it in a sentence."];
const STARTERS = ["Assalamu alaikum!","Boro vai / Apu, kemon achen?","Cha khaben?","Let’s practise English together"];
const PRESETS = ["english practice","spoken english","business english","ielts","job interview","cricket","bangla adda"];
const GREET = ["কিরে গরু! কেমন আছিস? 💕","আসসালামু আলাইকুম! 🌸","Boro vai, kemon achen? 🐮","আপু, ভালো আছেন? 🥰","চলুন আজ একটু English practice করি! ✨","Ek cup cha niye adda dei? ☕","মুউউউ! নতুন বন্ধু খুঁজছো? 💗"];
const LINES = ["Calling the herd… 🐄","Cow is walking over to you… 🌾","Moo… almost there 💕","Finding someone sweet… 🌸","Chewing grass while we wait… 🌿"];
const CH = 16 * 1024, MAXF = 5 * 1024 * 1024, IMG = ["image/png","image/jpeg","image/gif","image/webp"];
const CFG = window.CFG || {};
let token = null, cfW = null, verified = false;
let ws, backoff = 1000, state = "home", interests = [], kp, aes, pending = [], peerAlias, recent = [], typT, lineT, repArmed = false, tSent = 0, lastRun = 0, lastTyp = 0;
let sentMsgs = new Map(), unseen = [], rxf = new Map();

const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rid = () => b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^A-Za-z0-9]/g, "x");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fsz = n => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
const show = n => { state = n; document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === "s-" + n)); };
const alias = a => ({ name: ADJ[a[0]] + " " + ANI[a[1]][0], emoji: ANI[a[1]][1], hue: (a[0] * 30 + a[1] * 17) % 360 });
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const say = t => { $("homeMsg").textContent = t || ""; };

function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { backoff = 1000; };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  ws.onclose = () => {
    verified = false; token = null; if (cfW && window.turnstile) turnstile.reset(cfW); $("cf").hidden = false;
    $("onl").textContent = "reconnecting…";
    if (state === "find" || state === "chat") toHome("Connection lost. Reconnecting…");
    setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000);
  };
}
function toHome(msg) { clearInterval(lineT); aes = null; show("home"); say(msg); }

async function handle(m) {
  if (m.t === "hello" || m.t === "online") $("onl").textContent = (m.online || m.n) + " people online now";
  else if (m.t === "verified") { verified = true; $("cf").hidden = true; }
  else if (m.t === "captcha_failed") { token = null; if (cfW && window.turnstile) turnstile.reset(cfW); toHome("Verification failed. Please try again."); }
  else if (m.t === "waiting") { show("find"); let n = 0; $("fs").textContent = LINES[0]; clearInterval(lineT);
    lineT = setInterval(() => { n++; $("fs").textContent = n > 8 ? "Still searching… more people join every minute. Invite a friend! 💌" : LINES[n % LINES.length]; }, 2500); }
  else if (m.t === "matched") await startChat(m);
  else if (m.t === "relay") await onRelay(m.d);
  else if (m.t === "left") { sys(alias(peerAlias).name + " left the chat 👋"); $("pst").textContent = "● left"; $("t").disabled = true; $("typ").hidden = true; aes = null; }
  else if (m.t === "banned") toHome("You have been temporarily blocked after repeated reports.");
}
async function startChat(m) {
  clearInterval(lineT); aes = null; pending = []; recent = []; sentMsgs = new Map(); unseen = []; rxf = new Map();
  peerAlias = m.peer; repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "icon";
  const p = alias(peerAlias);
  $("pav").textContent = p.emoji; $("pav").style.background = "hsl(" + p.hue + " 70% 88%)";
  $("pn").textContent = p.name; $("pst").textContent = "● securing chat…"; $("log").textContent = ""; $("nm").hidden = true; $("t").disabled = true;
  sys("You’re connected with " + p.name + " " + p.emoji + ". Say hi! 👋");
  if (m.common && m.common.length) sys("You both like: " + m.common.join(", ") + " 🎯");
  show("chat");
  kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
  send({ t: "relay", d: JSON.stringify({ k: "key", pub: await crypto.subtle.exportKey("jwk", kp.publicKey) }) });
}
async function onRelay(d) {
  let o; try { o = JSON.parse(d); } catch { return; }
  if (o.k === "key" && !aes) {
    try {
      if (!o.pub || typeof o.pub.x !== "string" || typeof o.pub.y !== "string") return;
      const pub = await crypto.subtle.importKey("jwk", o.pub, { name: "ECDH", namedCurve: "P-256" }, false, []);
      aes = await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, kp.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      $("pst").textContent = "● online · encrypted 🔐"; $("t").disabled = false; if (matchMedia("(hover:hover)").matches) $("t").focus();
      for (const x of pending) await enc(x); pending = [];
    } catch { sys("Could not secure this chat. Press Next."); }
  } else if (o.k === "e" && aes) {
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, aes, unb64(o.ct));
      const x = JSON.parse(new TextDecoder().decode(pt));
      if (x.k === "msg") { addMsg(String(x.x).slice(0, 500), false); recent.push(String(x.x).slice(0, 200)); recent = recent.slice(-10); $("typ").hidden = true; if (x.id) { unseen.push(String(x.id).slice(0, 30)); markSeen(); } }
      else if (x.k === "typing") { if (Date.now() - lastTyp > 1500) { lastTyp = Date.now(); funnyRun(); } $("typ").hidden = false; clearTimeout(typT); typT = setTimeout(() => $("typ").hidden = true, 2500); }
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
function markSeen() { if (!unseen.length || !aes || state !== "chat" || document.visibilityState !== "visible") return; enc({ k: "seen", ids: unseen.slice(0, 100) }); unseen = []; }
document.addEventListener("visibilitychange", markSeen); addEventListener("focus", markSeen);

// ---------- Files (end-to-end encrypted, max 5 MB) ----------
async function sendFile(f) {
  if (!aes) return;
  if (f.size > MAXF) { sys("File too large (max 5 MB)."); return; }
  const id = rid(), name = f.name.slice(0, 100), buf = new Uint8Array(await f.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CH));
  const el = addMsg("📎 " + name + " (" + fsz(f.size) + ")", true, id), label = el.firstChild;
  if (IMG.includes(f.type)) { const im = document.createElement("img"); im.className = "pic"; im.src = URL.createObjectURL(f); el.prepend(im); }
  await enc({ k: "fs", id, name, size: f.size, type: f.type, n });
  for (let i = 0; i < n; i++) {
    if (!aes) return;
    await enc({ k: "fc", id, i, x: b64(buf.subarray(i * CH, (i + 1) * CH)) });
    label.textContent = "📎 " + name + " — sending " + Math.round((i + 1) / n * 100) + "%"; await sleep(55);
  }
  await enc({ k: "fe", id }); label.textContent = "📎 " + name + " (" + fsz(f.size) + ")";
}
function rxFile(x) {
  const id = String(x.id);
  if (x.k === "fs") {
    const n = +x.n, size = +x.size; if (!(n > 0 && n <= Math.ceil(MAXF / CH) + 1 && size >= 0 && size <= MAXF)) return;
    const name = String(x.name).slice(0, 100) || "file";
    rxf.set(id, { name, size, type: String(x.type), n, chunks: [], got: 0, el: addMsg("📎 Receiving " + name + "…", false) });
  } else if (x.k === "fc") {
    const f = rxf.get(id); if (!f || !(x.i >= 0 && x.i < f.n) || f.chunks[x.i] || typeof x.x !== "string") return; f.chunks[x.i] = unb64(x.x); f.got++;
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

// ---------- Home ----------
function drawPresets() { document.querySelectorAll("#presets button").forEach(b => b.classList.toggle("on", interests.includes(b.textContent))); }
PRESETS.forEach(p => { const b = document.createElement("button"); b.textContent = p; b.onclick = () => { const i = interests.indexOf(p); if (i >= 0) interests.splice(i, 1); else if (interests.length < 5) interests.push(p); drawPresets(); }; $("presets").append(b); });
function find() { send({ t: "find", interests, token }); token = null; }
function go() {
  if (!ws || ws.readyState !== 1) { say("Connecting… try again in a second 🐄"); return; }
  if (!$("age").checked) { say("Please tick the 18+ box first 💕"); const l = $("agel"); l.classList.remove("shake"); void l.offsetWidth; l.classList.add("shake"); return; }
  if (CFG.turnstile && !verified && !token) { say("Please finish the quick check below 🐮"); return; }
  say(""); find();
}
$("go").onclick = go;
$("next").onclick = () => { send({ t: "next" }); go(); };
$("cancel").onclick = () => { send({ t: "next" }); toHome(); };
function initCaptcha() {
  if (!CFG.turnstile) return;
  window.onTs = () => { cfW = turnstile.render("#cf", { sitekey: CFG.turnstile, callback: t => { token = t; say(""); }, "expired-callback": () => { token = null; }, "error-callback": () => { token = null; } }); };
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTs"; s.async = true; document.head.append(s);
}
let gi = 0; setInterval(() => { if (state !== "home") return; gi = (gi + 1) % GREET.length; const b = $("bub"); b.textContent = GREET[gi]; b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }, 3800);

// ---------- Chat controls ----------
$("f").onsubmit = e => { e.preventDefault(); const v = $("t").value.trim(); if (!v || $("t").disabled) return; $("t").value = ""; const id = rid(); addMsg(v, true, id); enc({ k: "msg", id, x: v.slice(0, 500) }); };
$("t").oninput = () => { if (Date.now() - lastRun > 1100) { lastRun = Date.now(); if (Math.random() < .7) funnyRun(); } if (aes && Date.now() - tSent > 2000) { tSent = Date.now(); enc({ k: "typing" }); } };
$("rev").onclick = () => { $("nm").hidden = !$("nm").hidden; if (!$("nm").hidden) $("rn").focus(); };
$("rs").onclick = () => { const n = $("rn").value.trim().slice(0, 30); if (!n || !aes) return; enc({ k: "name", x: n }); sys("You shared your name: " + n); $("rn").value = ""; $("nm").hidden = true; };
$("rep").onclick = () => {
  if (!repArmed) { repArmed = true; $("rep").textContent = "Confirm"; $("rep").className = "icon warn"; setTimeout(() => { if (repArmed) { repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "icon"; } }, 4000); return; }
  send({ t: "report", reason: "abuse", evidence: recent.join(" | ") }); repArmed = false; go();
};
$("att").onclick = () => { if (aes) $("fi").click(); };
$("fi").onchange = () => { const f = $("fi").files[0]; $("fi").value = ""; if (f) sendFile(f); };
const chip = (l, f) => { const b = document.createElement("button"); b.textContent = l; b.onclick = f; return b; };
$("tools").append(chip("💡 Practice topic", () => { $("t").value = PRACTICE[Math.random() * PRACTICE.length | 0]; $("t").focus(); }),
  ...STARTERS.map(t => chip(t, () => { if (aes) { const id = rid(); addMsg(t, true, id); enc({ k: "msg", id, x: t }); } })));

// ---------- Fun: "pip pip, side din!" a rickshaw and a cow run through the chat while someone types ----------
const COW = { em: "🐄", tag: "মুউউ!" }, RIDE = { em: "🛺", tag: "পিপ পিপ! সাইড দিন!" };
const OTHERS = [{ em: "🐐", tag: "ব্যা!" }, { em: "🐓", tag: "" }, { em: "🦆", tag: "প্যাক!" }, { em: "🐢", tag: "" }];
function runner(r) {
  if (state !== "chat") return;
  const d = document.createElement("span"); d.className = "runner" + (Math.random() < .5 ? " rev" : "");
  if (r.tag) { const t = document.createElement("span"); t.className = "tag"; t.textContent = r.tag; d.append(t); }
  const e = document.createElement("span"); e.className = "em"; e.textContent = r.em; d.append(e);
  d.style.top = (6 + Math.random() * 68) + "%"; d.style.animationDuration = (3.6 + Math.random() * 2.4).toFixed(1) + "s";
  $("logwrap").append(d); d.onanimationend = ev => { if (ev.target === d) d.remove(); };
}
function funnyRun() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const x = Math.random();
  if (x < .35) runner(COW);
  else if (x < .6) { runner(RIDE); setTimeout(() => runner(COW), 1100); }   // rickshaw honks, cow runs!
  else if (x < .8) runner(RIDE);
  else runner(OTHERS[Math.random() * OTHERS.length | 0]);
}
initCaptcha();
connect();
