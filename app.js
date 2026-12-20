"use strict";
const $ = id => document.getElementById(id);
const ICE = {
  "goal-english": ["Tell me about your day in three sentences.", "What did you do last weekend?", "Describe your hometown.", "What’s your favourite film, and why?", "Teach me one new English word today!", "What are your goals for this year?"],
  "goal-business": ["What industry do you work in?", "What’s the biggest challenge in your work right now?", "How did you start your career?", "Which tools do you use every day?", "What would a great partnership look like for you?", "What’s your 30-second pitch?"]
};
const GOALS = { "goal-english": "English practice 🗣️", "goal-business": "Business networking 💼" };
const REACT = ["😂", "❤️", "👍", "😮", "🔥", "🎉"];
const LINES = ["Scanning the globe… 🌍", "Knocking on a stranger’s door… 🚪", "Finding someone fun… 🎈", "Shuffling the people… 🎲", "Almost there… ✨"];
const JERR = { nf: "Meeting not found.", over: "This meeting has ended.", full: "This meeting already has two people in it." };
const CFG = window.CFG || {};
const CH = 12288, FREE_MIN = 15, MAXF = () => (me && me.pro ? 25e6 : 2e6);
let me = null, authTok = null, wsAuthed = false, pendingJoin = null, inRoom = false, autoCall = false, goal = "goal-english", mode = "login";
let pc = null, ms = null, callState = "idle", iceQ = [], muted = false, camOff = false, sharing = null, ipNote = false, tickT = null;
let token = null, cfW = null, verified = false, myPub = "", safety = "", urlCode = null;
let ws, backoff = 1000, state = "auth", interests = [], kp = null, aes, pending = [], peerName = "", recent = [], typT, lineT, repArmed = false, tSent = 0, earlyKey = null;
let sent = new Map(), unseen = [], rx = null, mq = Promise.resolve(), myRole = "";
try { authTok = localStorage.getItem("mc_t"); } catch {}
{ const m = location.pathname.match(/^\/m\/([a-f0-9]{12})$/); if (m) urlCode = m[1]; }

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const sleep = n => new Promise(r => setTimeout(r, n));
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, "0")).join("");
const hue = s => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360;
const fsz = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + " KB" : (n / 1e6).toFixed(1) + " MB";
const fmt = t => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const show = n => { state = n; document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === "s-" + n)); };
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const api = async (p, b) => {
  const r = await fetch("/api/" + p, { method: b === undefined ? "GET" : "POST", headers: { "content-type": "application/json", ...(authTok ? { authorization: "Bearer " + authTok } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) });
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.error || "Something went wrong."), { code: r.status });
  return j;
};

// ---------- accounts ----------
function setMode(m) {
  mode = m; $("nmI").hidden = $("agel").hidden = m !== "signup";
  $("aok").textContent = m === "signup" ? "Create account" : "Log in"; $("pw").autocomplete = m === "signup" ? "new-password" : "current-password";
  $("sw").textContent = m === "signup" ? "Have an account? Log in" : "New here? Create an account"; $("aerr").textContent = "";
}
$("sw").onclick = () => setMode(mode === "login" ? "signup" : "login");
$("au").onsubmit = async e => {
  e.preventDefault(); $("aerr").textContent = "";
  try {
    const r = await api(mode, { email: $("em").value, password: $("pw").value, name: $("nmI").value, age18: $("age").checked });
    authTok = r.token; try { localStorage.setItem("mc_t", authTok); } catch {}
    me = r.user; $("pw").value = ""; afterLogin();
  } catch (err) { $("aerr").textContent = err.message; }
};
function logoutLocal(msg) {
  endCall(false); aes = null; authTok = null; me = null; wsAuthed = false;
  try { localStorage.removeItem("mc_t"); } catch {}
  send({ t: "auth", token: "" }); show("auth"); setMode("login"); $("aerr").textContent = msg || "";
}
$("out").onclick = async () => { try { await api("logout", {}); } catch {} logoutLocal(); };
function drawPlan() {
  $("hi").textContent = "Hi, " + me.name; $("plan").textContent = me.pro ? "⭐ Pro" : "Free plan";
  $("up").hidden = me.pro; $("bill").hidden = !(me.pro && me.billing);
}
function sendAuth() { if (me && authTok) send({ t: "auth", token: authTok }); }
async function pollPro(n) { try { me = await api("me"); drawPlan(); } catch {} if (me && !me.pro && n > 0) setTimeout(() => pollPro(n - 1), 3000); }
function afterLogin() {
  drawPlan(); show("home"); sendAuth(); loadMeetings();
  if (urlCode) { pendingJoin = urlCode; urlCode = null; history.replaceState(null, "", "/"); }
  if (/[?&]paid=1/.test(location.search)) { history.replaceState(null, "", "/"); pollPro(5); }
}
$("sub").onclick = async () => { $("upmsg").textContent = ""; try { location.href = (await api("checkout", {})).url; } catch (e) { $("upmsg").textContent = e.message; } };
let delArmed = false;
$("del").onclick = async () => {
  if (!delArmed) { delArmed = true; $("del").textContent = "Tap again to delete everything"; setTimeout(() => { delArmed = false; $("del").textContent = "Delete my account"; }, 5000); return; }
  try { await api("delete-account", {}); logoutLocal("Your account was deleted."); } catch (e) { $("homeMsg").textContent = e.message; }
  delArmed = false; $("del").textContent = "Delete my account";
};
$("bill").onclick = async () => { try { location.href = (await api("portal", {})).url; } catch (e) { $("homeMsg").textContent = e.message; } };

// ---------- meetings ----------
async function loadMeetings() { try { drawMeetings((await api("meetings")).meetings); } catch {} }
function drawMeetings(list) {
  const box = $("ml"); box.textContent = "";
  if (!list.length) { const p = document.createElement("p"); p.className = "sub small"; p.textContent = "No upcoming meetings. Pro members can schedule one above."; box.append(p); return; }
  list.forEach(mt => {
    const d = document.createElement("div"); d.className = "mi";
    const b = document.createElement("b"); b.textContent = mt.title;
    const s = document.createElement("span"); s.textContent = fmt(mt.start) + " · " + mt.mins + " min";
    const r = document.createElement("div"); r.className = "row";
    [["Join", () => joinRoom(mt.code)], ["Copy invite link", () => copyLink(mt.code)], ["📅", () => ics(mt)], ["🗑", async () => { try { await api("meetings/delete", { code: mt.code }); } catch {} loadMeetings(); }]]
      .forEach(([l, f]) => { const x = document.createElement("button"); x.className = "ghost"; x.textContent = l; x.onclick = f; r.append(x); });
    d.append(b, s, r); box.append(d);
  });
}
function copyLink(code) {
  const url = location.origin + "/m/" + code;
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { $("mmsg").textContent = "Invite link copied ✔"; }, () => { $("mmsg").textContent = url; });
}
function ics(mt) {
  const z = x => new Date(x).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MaskChat//EN", "BEGIN:VEVENT", "UID:" + mt.code + "@maskchat", "DTSTAMP:" + z(Date.now()), "DTSTART:" + z(mt.start), "DTEND:" + z(mt.start + mt.mins * 6e4),
    "SUMMARY:" + mt.title.replace(/[,;\\\r\n]/g, " "), "DESCRIPTION:Join: " + location.origin + "/m/" + mt.code, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = "meeting.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("mf").onsubmit = async e => {
  e.preventDefault(); $("mmsg").textContent = "";
  const start = new Date($("md").value).getTime();
  if (!$("mt").value.trim() || !start) { $("mmsg").textContent = "Enter a title and a date and time."; return; }
  try { await api("meetings", { title: $("mt").value.trim(), start, mins: +$("mdur").value }); $("mt").value = ""; $("mmsg").textContent = ""; loadMeetings(); }
  catch (err) { $("mmsg").textContent = err.code === 402 ? "Scheduling is a Pro feature ⭐ Upgrade below to schedule meetings." : err.message; }
};
function joinRoom(code) { $("homeMsg").textContent = ""; if (wsAuthed) send({ t: "join", code }); else pendingJoin = code; }
$("jb").onclick = () => { const m = $("jc").value.match(/[a-f0-9]{12}/i); if (!m) { $("homeMsg").textContent = "Paste a valid meeting link or code."; return; } joinRoom(m[0].toLowerCase()); };

// ---------- connection ----------
function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { backoff = 1000; wsAuthed = false; sendAuth(); refreshGo(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } mq = mq.then(() => handle(m)).catch(() => {}); };   // handle messages strictly in order
  ws.onclose = () => {
    verified = false; token = null; wsAuthed = false; if (cfW && window.turnstile) turnstile.reset(cfW); $("cf").hidden = false;
    $("go").disabled = true; $("onl").textContent = "reconnecting…";
    if (state !== "home" && state !== "auth") toHome("Connection lost. Reconnecting…");
    setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000);
  };
}
function toHome(msg) { endCall(false); clearInterval(lineT); aes = null; inRoom = false; rx = null; show("home"); $("homeMsg").textContent = msg || ""; loadMeetings(); }

async function handle(m) {
  if (m.t === "hello" || m.t === "online") $("onl").textContent = (m.online || m.n) + " people online now";
  else if (m.t === "me") { if (!me) return; wsAuthed = true; me.pro = m.pro; refreshGo(); if (pendingJoin) { send({ t: "join", code: pendingJoin }); pendingJoin = null; } }
  else if (m.t === "needlogin") { if (me) logoutLocal("Please log in again."); }
  else if (m.t === "verified") { verified = true; $("cf").hidden = true; }
  else if (m.t === "captcha_failed") { token = null; if (cfW && window.turnstile) turnstile.reset(cfW); toHome("Verification failed. Please try again."); refreshGo(); }
  else if (m.t === "waiting") { show("find"); let n = 0; $("fs").textContent = LINES[0]; clearInterval(lineT);
    lineT = setInterval(() => { n++; $("fs").textContent = n > 8 ? "Still searching… more people join every minute. Invite a friend! 💌" : LINES[n % LINES.length]; }, 2500); }
  else if (m.t === "roomwait") { show("find"); clearInterval(lineT); $("fs").textContent = "Waiting in “" + m.title + "” for the other person to join…"; }
  else if (m.t === "joinerr") toHome(m.e === "early" ? "You can join 10 minutes before the start (" + fmt(m.start) + ")." : JERR[m.e] || "Could not join.");
  else if (m.t === "matched") await startChat(m);
  else if (m.t === "relay") await onRelay(m.d);
  else if (m.t === "left") { endCall(false); rx = null; sys(peerName + " left the chat 👋"); $("pst").textContent = "● left"; $("t").disabled = true; $("typ").hidden = true; aes = null; }
  else if (m.t === "banned") toHome("You have been temporarily blocked after repeated reports.");
}
async function startChat(m) {
  endCall(false);
  clearInterval(lineT); aes = null; kp = null; earlyKey = null; pending = []; recent = []; sent = new Map(); unseen = []; rx = null; peerName = m.peer; repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost";
  inRoom = !!m.room; myRole = m.role; autoCall = inRoom && m.role === "a"; $("next").textContent = inRoom ? "Leave" : "Next ⏭";
  $("pav").textContent = [...peerName][0].toUpperCase(); $("pav").style.background = "hsl(" + hue(peerName) + " 70% 85%)";
  $("pn").textContent = peerName; $("pst").textContent = "● securing chat…"; $("log").textContent = ""; $("t").disabled = true;
  sys((inRoom ? "Meeting “" + m.room + "” – you’re connected with " : "You’re connected with ") + peerName + ". Say hi! 👋");
  const g = (m.common || []).find(x => GOALS[x]); if (g) sys("You both chose: " + GOALS[g]);
  const rest = (m.common || []).filter(x => !x.startsWith("goal-") && !x.startsWith("lvl-")); if (rest.length) sys("You both like: " + rest.join(", ") + " 🎯");
  show("chat");
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]); kp = pair;
  const jwk = await crypto.subtle.exportKey("jwk", kp.publicKey); myPub = jwk.x + "." + jwk.y; safety = "";
  send({ t: "relay", d: JSON.stringify({ k: "key", pub: jwk }) });
  if (earlyKey) { const e = earlyKey; earlyKey = null; await onRelay(e); }
}
async function onRelay(d) {
  let o; try { o = JSON.parse(d); } catch { return; }
  if (o.k === "key" && !aes) {
    if (!kp) { earlyKey = d; return; }
    try {
      if (!o.pub || typeof o.pub.x !== "string" || typeof o.pub.y !== "string") return;
      const pub = await crypto.subtle.importKey("jwk", o.pub, { name: "ECDH", namedCurve: "P-256" }, false, []);
      aes = await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, kp.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      safety = await safetyCode(myPub, o.pub.x + "." + o.pub.y);
      $("pst").textContent = "● encrypted 🔐"; $("t").disabled = false; $("t").focus();
      for (const x of pending) await enc(x); pending = [];
      if (autoCall) { autoCall = false; startCall(); }
    } catch { sys("Could not secure this chat. Press Next."); }
  } else if (o.k === "e" && aes) {
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, aes, unb64(o.ct));
      const x = JSON.parse(new TextDecoder().decode(pt));
      if (x.k === "msg") {
        const t = String(x.x).slice(0, 500); addMsg(t, false); recent.push(t.slice(0, 200)); recent = recent.slice(-10); $("typ").hidden = true;
        if (typeof x.id === "string") { unseen.push(x.id.slice(0, 16)); flushSeen(); }
      }
      else if (x.k === "seen") { const s = sent.get(String(x.id)); if (s) { s.textContent = "✓✓ Seen"; s.classList.add("seen"); } }
      else if (x.k === "typing") { $("typ").hidden = false; clearTimeout(typT); typT = setTimeout(() => $("typ").hidden = true, 2500); }
      else if (x.k === "fmeta" || x.k === "fchunk") await onFile(x);
      else if (x.k) await handleCall(x);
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
function addMsg(t, mine, id) {
  const d = document.createElement("div"); d.className = "m" + (mine ? " me" : ""); d.textContent = t;
  if (mine && id) { const s = document.createElement("small"); s.className = "rc"; s.textContent = "✓ Sent"; d.append(s); sent.set(id, s); }
  $("log").append(d); $("log").scrollTop = 1e9;
}
// Seen receipts: tell the sender once a message has been shown on a visible screen.
function flushSeen() { if (document.visibilityState !== "visible" || state !== "chat") return; while (unseen.length) enc({ k: "seen", id: unseen.shift() }); }
document.addEventListener("visibilitychange", flushSeen); window.addEventListener("focus", flushSeen);

// ---------- files (encrypted, chunked through the relay) ----------
function fileBubble(mine, text) { const d = document.createElement("div"); d.className = "m" + (mine ? " me" : ""); d.textContent = text; $("log").append(d); $("log").scrollTop = 1e9; return d; }
const cleanName = n => String(n || "file").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 80) || "file";
$("fb").onclick = () => { if (aes) $("fi").click(); };
$("fi").onchange = () => {
  const f = $("fi").files[0]; $("fi").value = ""; if (!f || !aes) return;
  if (f.size > MAXF()) { sys("File too large. Limit: " + fsz(MAXF()) + (me.pro ? "." : " on the Free plan. Pro allows 25 MB ⭐")); return; }
  sendFile(f);
};
async function sendFile(f) {
  const id = rid(), n = Math.ceil(f.size / CH) || 1, name = cleanName(f.name), el = fileBubble(true, "📎 " + name + " · " + fsz(f.size) + " · sending 0%");
  await enc({ k: "fmeta", id, name, size: f.size, n });
  for (let i = 0; i < n; i++) {
    if (!aes) { el.textContent = "📎 " + name + " · ⚠️ not sent (chat closed)"; return; }
    const buf = await f.slice(i * CH, (i + 1) * CH).arrayBuffer();
    while (ws && ws.bufferedAmount > 1e6) await sleep(50);
    await enc({ k: "fchunk", id, i, d: b64(buf) });
    el.textContent = "📎 " + name + " · " + fsz(f.size) + " · sending " + Math.round((i + 1) / n * 100) + "%";
  }
  el.textContent = "📎 " + name + " · " + fsz(f.size) + " · sent ✓";
}
async function onFile(x) {
  if (x.k === "fmeta") {
    const size = +x.size, n = +x.n;
    if (rx || !(size >= 0 && size <= 25e6) || n !== (Math.ceil(size / CH) || 1)) return;
    const name = cleanName(x.name); rx = { id: String(x.id), name, size, n, parts: [], got: 0, bytes: 0, el: fileBubble(false, "📎 " + name + " · " + fsz(size) + " · receiving 0%") };
  } else if (rx && x.k === "fchunk" && String(x.id) === rx.id && x.i === rx.got && typeof x.d === "string") {
    const u = unb64(x.d); rx.bytes += u.length;
    if (rx.bytes > rx.size) { rx.el.textContent = "⚠️ File transfer rejected."; rx = null; return; }
    rx.parts.push(u); rx.got++;
    if (rx.got < rx.n) { rx.el.textContent = "📎 " + rx.name + " · " + fsz(rx.size) + " · receiving " + Math.round(rx.got / rx.n * 100) + "%"; return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(rx.parts)); a.download = rx.name; a.rel = "noopener"; a.textContent = rx.name + " (" + fsz(rx.size) + ") – Download";
    const w = document.createElement("small"); w.className = "note"; w.textContent = "Only open files from people you trust.";
    rx.el.textContent = "📎 "; rx.el.append(a, w); rx = null;
  }
}

// ---------- video calls (WebRTC; signalling goes through the encrypted chat channel) ----------
function bar(txt, l1, f1, l2, f2) {
  $("cb").hidden = !txt; $("ct").textContent = txt || "";
  [[$("c1"), l1, f1], [$("c2"), l2, f2]].forEach(([el, l, f]) => { el.hidden = !l; el.textContent = l || ""; el.onclick = f; });
}
async function media() {
  if (!navigator.mediaDevices || !window.RTCPeerConnection) { sys("Video calls are not supported in this browser."); return false; }
  const v = me.pro ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } : { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } };
  try { ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: v }); return true; }
  catch {
    try { ms = await navigator.mediaDevices.getUserMedia({ audio: true }); sys("Camera unavailable – joining with audio only."); return true; }
    catch { sys("Camera and microphone access was blocked. Allow it in your browser to make video calls."); return false; }
  }
}
async function mkPc() {
  const cfg = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
  try { const t = (await api("turn")).turn; if (t) cfg.iceServers.push(t); } catch {}
  if (CFG.relay) cfg.iceTransportPolicy = "relay";
  if (!ipNote && !CFG.relay) { ipNote = true; sys("🔒 Video calls connect you directly with your partner, which can reveal your IP address to them. Only call people you are comfortable with."); }
  if (!ms) throw new Error("ended");
  pc = new RTCPeerConnection(cfg);
  ms.getTracks().forEach(t => pc.addTrack(t, ms));
  pc.onicecandidate = e => { if (e.candidate) enc({ k: "ice", c: e.candidate.toJSON() }); };
  pc.ontrack = e => {
    const v = $("rv"); v.srcObject = e.streams[0];
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); sys("Tap the video to turn the sound on."); v.onclick = () => { v.muted = false; v.onclick = null; }; });
  };
  pc.oniceconnectionstatechange = () => {   // older browsers have no connectionState
    if (!pc) return; const s = pc.iceConnectionState;
    if (s === "connected" || s === "completed") goLive();
    else if (s === "failed") { sys("The call could not connect (a strict network may need a TURN server)."); endCall(true); }
    else if (s === "disconnected") { const p = pc; setTimeout(() => { if (pc === p && p.iceConnectionState === "disconnected") { sys("Connection lost. Call ended."); endCall(true); } }, 8000); }
  };
  pc.onconnectionstatechange = () => {
    if (!pc) return;
    if (pc.connectionState === "connected") goLive();
    else if (pc.connectionState === "failed") { sys("The call could not connect (a strict network may need a TURN server)."); endCall(true); }
  };
}
function goLive() {
  if (callState === "live") return;
  callState = "live"; bar(""); $("stage").hidden = false; $("lv").srcObject = ms;
  pc.getSenders().filter(s => s.track && s.track.kind === "video").forEach(s => {   // Pro gets a much higher video bitrate
    const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
    p.encodings[0].maxBitrate = me.pro ? 2500000 : 600000; s.setParameters(p).catch(() => {});
  });
  if (!me.pro) {
    const end = Date.now() + FREE_MIN * 60e3; $("tmr").hidden = false;
    const tick = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); $("tmr").textContent = "Free plan · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " left";
      if (!s) { sys("Free video calls are limited to " + FREE_MIN + " minutes. Upgrade to Pro for unlimited calls ⭐"); endCall(true); } };
    tick(); tickT = setInterval(tick, 1000);
  }
}
function stopShare() {
  if (!sharing) return;
  sharing.getTracks().forEach(t => t.stop()); sharing = null;
  const cam = ms && ms.getVideoTracks()[0], snd = pc && pc.getSenders().find(s => s.track && s.track.kind === "video");
  if (snd && cam) snd.replaceTrack(cam);
  $("lv").srcObject = ms; $("bs").textContent = "🖥️";
}
function endCall(notify) {
  if (notify && callState !== "idle") enc({ k: "hangup" });
  clearInterval(tickT); $("tmr").hidden = true; stopShare();
  if (pc) { pc.close(); pc = null; }
  if (ms) { ms.getTracks().forEach(t => t.stop()); ms = null; }
  $("rv").srcObject = null; $("lv").srcObject = null; $("stage").hidden = true;
  callState = "idle"; iceQ = []; muted = camOff = false; $("bm").textContent = "🎙️"; $("bc").textContent = "📷"; bar("");
}
$("bm").onclick = () => { if (!ms) return; muted = !muted; ms.getAudioTracks().forEach(t => t.enabled = !muted); $("bm").textContent = muted ? "🔇" : "🎙️"; };
$("bc").onclick = () => { if (!ms) return; camOff = !camOff; ms.getVideoTracks().forEach(t => t.enabled = !camOff); $("bc").textContent = camOff ? "🚫" : "📷"; };
$("bh").onclick = () => endCall(true);
if (!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)) $("bs").hidden = true;
$("bs").onclick = async () => {
  if (sharing) return stopShare();
  const snd = pc && pc.getSenders().find(s => s.track && s.track.kind === "video");
  if (!snd) { sys("Turn on your camera first to share your screen."); return; }
  try {
    const d = await navigator.mediaDevices.getDisplayMedia({ video: true }), t = d.getVideoTracks()[0];
    await snd.replaceTrack(t); sharing = d; t.onended = stopShare; $("lv").srcObject = d; $("bs").textContent = "⏹️";
  } catch {}
};
async function flushIce() { for (const c of iceQ) { try { await pc.addIceCandidate(c); } catch {} } iceQ = []; }
async function acceptCall() {
  if (!(await media())) { enc({ k: "calldec" }); callState = "idle"; bar(""); return; }
  callState = "connecting"; bar("Connecting…", "", null, "Cancel", () => endCall(true));
  try { await mkPc(); } catch { endCall(true); return; }
  enc({ k: "callacc" });
}
async function handleCall(x) {
  try {
    if (x.k === "callreq") {
      if (callState === "calling") {   // both pressed call at once: "b" accepts the call from "a"
        if (myRole !== "b") return;
        callState = "connecting"; bar("Connecting…", "", null, "Cancel", () => endCall(true)); await mkPc(); enc({ k: "callacc" }); return;
      }
      if (callState !== "idle") { enc({ k: "calldec" }); return; }
      callState = "ringing";
      bar(peerName + " is inviting you to a video call 📹", "Join", acceptCall, "Decline", () => { enc({ k: "calldec" }); callState = "idle"; bar(""); });
    } else if (x.k === "callacc" && callState === "calling") {
      callState = "connecting"; bar("Connecting…", "", null, "Cancel", () => endCall(true));
      await mkPc(); const o = await pc.createOffer(); await pc.setLocalDescription(o); enc({ k: "offer", sdp: o.sdp });
    } else if (x.k === "offer" && pc && callState === "connecting" && typeof x.sdp === "string" && x.sdp.length < 20000) {
      await pc.setRemoteDescription({ type: "offer", sdp: x.sdp }); await flushIce();
      const a = await pc.createAnswer(); await pc.setLocalDescription(a); enc({ k: "answer", sdp: a.sdp });
    } else if (x.k === "answer" && pc && typeof x.sdp === "string" && x.sdp.length < 20000) {
      await pc.setRemoteDescription({ type: "answer", sdp: x.sdp }); await flushIce();
    } else if (x.k === "ice" && pc && x.c && typeof x.c === "object") {
      if (pc.remoteDescription) { try { await pc.addIceCandidate(x.c); } catch {} } else iceQ.push(x.c);
    } else if (x.k === "calldec" && callState === "calling") { sys("Call declined."); endCall(false); }
    else if (x.k === "hangup" && callState !== "idle") { sys("Call ended."); endCall(false); }
  } catch { sys("The call failed."); endCall(true); }
}
async function startCall() {
  if (!aes || callState !== "idle") return;
  if (!(await media())) return;
  callState = "calling"; bar("📹 Calling… waiting for your partner", "", null, "Cancel", () => endCall(true)); enc({ k: "callreq" });
}
$("call").onclick = startCall;

// ---------- misc ----------
async function safetyCode(a, b) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([a, b].sort().join("|"))));
  const g = []; for (let i = 0; i < 5; i++) g.push(String(((h[i * 3] << 16) | (h[i * 3 + 1] << 8) | h[i * 3 + 2]) % 100000).padStart(5, "0"));
  return g.join(" ");
}
function refreshGo() { $("go").disabled = !(ws && ws.readyState === 1 && wsAuthed && (!CFG.turnstile || verified || token)); }
function find() {
  if (!wsAuthed || (CFG.turnstile && !verified && !token)) return;
  send({ t: "find", interests: [goal, $("lvl").value, ...interests.slice(0, 3)], token }); token = null;
}
function initCaptcha() {
  if (!CFG.turnstile) return;
  window.onTs = () => { cfW = turnstile.render("#cf", { sitekey: CFG.turnstile, callback: t => { token = t; refreshGo(); }, "expired-callback": () => { token = null; refreshGo(); }, "error-callback": () => { token = null; refreshGo(); } }); };
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTs"; s.async = true; document.head.append(s);
}
function drawChips() { $("chips").textContent = ""; interests.forEach((i, n) => { const s = document.createElement("span"); s.textContent = i + " ✕"; s.onclick = () => { interests.splice(n, 1); drawChips(); }; $("chips").append(s); }); }
$("int").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const v = $("int").value.trim().toLowerCase().slice(0, 20); if (v && interests.length < 3 && !interests.includes(v)) { interests.push(v); drawChips(); } $("int").value = ""; } };
document.querySelectorAll("#goal button").forEach(b => b.onclick = () => { goal = b.dataset.g; document.querySelectorAll("#goal button").forEach(x => x.classList.toggle("on", x === b)); });
$("sc").onclick = () => { if (!safety) { sys("Safety code isn’t ready yet."); return; } sys("🔐 Safety code: " + safety + ". Compare it with your partner through a different channel, outside this chat. If it matches, nobody is intercepting your messages."); };
$("go").onclick = find;
$("next").onclick = () => { endCall(false); if (inRoom) { send({ t: "next" }); toHome(); return; } send({ t: "next" }); find(); };
$("cancel").onclick = () => { send({ t: "next" }); toHome(); };
$("f").onsubmit = e => { e.preventDefault(); const v = $("t").value.trim(); if (!v || $("t").disabled) return; $("t").value = ""; const id = rid(); addMsg(v, true, id); enc({ k: "msg", id, x: v.slice(0, 500) }); };
$("t").oninput = () => { if (aes && Date.now() - tSent > 2000) { tSent = Date.now(); enc({ k: "typing" }); } };
$("rep").onclick = () => {
  if (!repArmed) { repArmed = true; $("rep").textContent = "Confirm"; $("rep").className = "warn"; setTimeout(() => { if (repArmed) { repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost"; } }, 4000); return; }
  send({ t: "report", reason: "abuse", evidence: recent.join(" | ") }); repArmed = false; if (inRoom) toHome(); else find();
};
$("tools").append(...[["🎲 Icebreaker", () => { const l = ICE[goal]; $("t").value = l[Math.random() * l.length | 0]; $("t").focus(); }], ...REACT.map(r => [r, () => { if (aes) { const id = rid(); addMsg(r, true, id); enc({ k: "msg", id, x: r }); } }])]
  .map(([l, f]) => { const b = document.createElement("button"); b.className = "ghost"; b.textContent = l; b.onclick = f; return b; }));

(async function boot() {
  initCaptcha(); connect(); setMode("login");
  if (authTok) { try { me = await api("me"); } catch { authTok = null; try { localStorage.removeItem("mc_t"); } catch {} } }
  if (me) afterLogin(); else show("auth");
})();
