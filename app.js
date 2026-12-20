"use strict";
const $ = id => document.getElementById(id);
const ADJ = ["Sneaky","Sleepy","Cosmic","Jolly","Brave","Fuzzy","Mystic","Zesty","Chill","Wild","Silly","Lucky"];
const ANI = [["Panda","🐼"],["Fox","🦊"],["Owl","🦉"],["Koala","🐨"],["Tiger","🐯"],["Penguin","🐧"],["Frog","🐸"],["Unicorn","🦄"],["Octopus","🐙"],["Llama","🦙"],["Otter","🦦"],["Dragon","🐲"]];
const ICE = ["What’s the best thing that happened to you this week?","If you could teleport anywhere right now, where to?","Cats or dogs? Defend your answer!","What song is stuck in your head?","What’s your hidden talent?","Where in the world are you chatting from?","Pineapple on pizza: yes or no?","What would you do with a free day?"];
const REACT = ["😂","❤️","👍","😮","🔥","🎉"];
const LINES = ["Scanning the globe… 🌍","Knocking on a stranger’s door… 🚪","Finding someone fun… 🎈","Shuffling the people… 🎲","Almost there… ✨"];
const CFG = window.CFG || {};
let pc = null, ms = null, callState = "idle", iceQ = [], muted = false, ipNote = false;
let token = null, cfW = null, verified = false, myPub = "", safety = "";
let ws, backoff = 1000, state = "home", interests = [], kp, aes, pending = [], peerAlias, recent = [], typT, lineT, repArmed = false, tSent = 0;

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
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
    if (state !== "home") { toHome("Connection lost. Reconnecting…"); }
    setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000);
  };
}
function toHome(msg) { endCall(false); clearInterval(lineT); aes = null; show("home"); $("homeMsg").textContent = msg || ""; }

async function handle(m) {
  if (m.t === "hello" || m.t === "online") $("onl").textContent = (m.online || m.n) + " people online now";
  else if (m.t === "verified") { verified = true; $("cf").hidden = true; }
  else if (m.t === "captcha_failed") { token = null; if (cfW && window.turnstile) turnstile.reset(cfW); toHome("Verification failed. Please try again."); refreshGo(); }
  else if (m.t === "waiting") { show("find"); let n = 0; $("fs").textContent = LINES[0]; clearInterval(lineT);
    lineT = setInterval(() => { n++; $("fs").textContent = n > 8 ? "Still searching… more people join every minute. Invite a friend! 💌" : LINES[n % LINES.length]; }, 2500); }
  else if (m.t === "matched") await startChat(m);
  else if (m.t === "relay") await onRelay(m.d);
  else if (m.t === "left") { endCall(false); sys(alias(peerAlias).name + " left the chat 👋"); $("pst").textContent = "● left"; $("t").disabled = true; $("typ").hidden = true; aes = null; }
  else if (m.t === "banned") toHome("You have been temporarily blocked after repeated reports.");
}
async function startChat(m) {
  endCall(false);
  clearInterval(lineT); aes = null; pending = []; recent = []; peerAlias = m.peer; repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost";
  const p = alias(peerAlias);
  $("pav").textContent = p.emoji; $("pav").style.background = "hsl(" + p.hue + " 70% 85%)";
  $("pn").textContent = p.name; $("pst").textContent = "● securing chat…"; $("log").textContent = ""; $("nm").hidden = true; $("t").disabled = true;
  sys("You’re connected with " + p.name + " " + p.emoji + ". Say hi! 👋");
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
      if (x.k === "msg") { addMsg(String(x.x).slice(0, 500), false); recent.push(String(x.x).slice(0, 200)); recent = recent.slice(-10); $("typ").hidden = true; }
      else if (x.k === "typing") { $("typ").hidden = false; clearTimeout(typT); typT = setTimeout(() => $("typ").hidden = true, 2500); }
      else if (x.k === "name") sys(alias(peerAlias).name + " shared their name: " + String(x.x).slice(0, 30) + " 🪪");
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
function addMsg(t, me) { const d = document.createElement("div"); d.className = "m" + (me ? " me" : ""); d.textContent = t; $("log").append(d); $("log").scrollTop = 1e9; }
// ---------- Voice calls (WebRTC, signalling goes through the encrypted chat channel) ----------
function bar(txt, l1, f1, l2, f2) {
  $("cb").hidden = !txt; $("ct").textContent = txt || "";
  [[$("c1"), l1, f1], [$("c2"), l2, f2]].forEach(([el, l, f]) => { el.hidden = !l; el.textContent = l || ""; el.onclick = f; });
}
async function mic() {
  if (!navigator.mediaDevices || !window.RTCPeerConnection) { sys("Voice calls are not supported in this browser."); return false; }
  try { ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); return true; }
  catch { sys("Microphone access was blocked. Allow it in your browser to make voice calls."); return false; }
}
function mkPc() {
  const cfg = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
  if (CFG.turn) cfg.iceServers.push(CFG.turn);
  if (CFG.relay) cfg.iceTransportPolicy = "relay";
  if (!ipNote && !CFG.relay) { ipNote = true; sys("🔒 Voice calls connect you directly with your partner, which can reveal your IP address to them. Only call people you are comfortable with."); }
  pc = new RTCPeerConnection(cfg);
  ms.getTracks().forEach(t => pc.addTrack(t, ms));
  pc.onicecandidate = e => { if (e.candidate) enc({ k: "ice", c: e.candidate.toJSON() }); };
  pc.ontrack = e => { $("ra").srcObject = e.streams[0]; };
  pc.onconnectionstatechange = () => {
    if (!pc) return;
    if (pc.connectionState === "connected") { callState = "live"; muted = false; bar("🎙️ Voice call connected", "Mute", () => { muted = !muted; ms.getAudioTracks().forEach(t => t.enabled = !muted); $("c1").textContent = muted ? "Unmute" : "Mute"; }, "Hang up", () => endCall(true)); }
    else if (pc.connectionState === "failed") { sys("The call could not connect (a strict network may need a TURN server)."); endCall(true); }
  };
}
function endCall(notify) {
  if (notify && callState !== "idle") enc({ k: "hangup" });
  if (pc) { pc.close(); pc = null; }
  if (ms) { ms.getTracks().forEach(t => t.stop()); ms = null; }
  $("ra").srcObject = null; callState = "idle"; iceQ = []; muted = false; bar("");
}
async function flushIce() { for (const c of iceQ) { try { await pc.addIceCandidate(c); } catch {} } iceQ = []; }
async function acceptCall() {
  if (!(await mic())) { enc({ k: "calldec" }); callState = "idle"; bar(""); return; }
  callState = "connecting"; bar("Connecting…", "", null, "Cancel", () => endCall(true));
  mkPc(); enc({ k: "callacc" });
}
async function handleCall(x) {
  try {
    if (x.k === "callreq") {
      if (callState !== "idle") { enc({ k: "calldec" }); return; }
      callState = "ringing";
      bar(alias(peerAlias).name + " wants a voice call 📞", "Accept", acceptCall, "Decline", () => { enc({ k: "calldec" }); callState = "idle"; bar(""); });
    } else if (x.k === "callacc" && callState === "calling") {
      callState = "connecting"; bar("Connecting…", "", null, "Cancel", () => endCall(true));
      mkPc(); const o = await pc.createOffer(); await pc.setLocalDescription(o); enc({ k: "offer", sdp: o.sdp });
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
$("call").onclick = async () => {
  if (!aes || callState !== "idle") return;
  if (!(await mic())) return;
  callState = "calling"; bar("📞 Calling… waiting for your partner", "", null, "Cancel", () => endCall(true)); enc({ k: "callreq" });
};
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

// Home: interests
function drawChips() { $("chips").textContent = ""; interests.forEach((i, n) => { const s = document.createElement("span"); s.textContent = i + " ✕"; s.onclick = () => { interests.splice(n, 1); drawChips(); }; $("chips").append(s); }); }
$("int").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const v = $("int").value.trim().toLowerCase().slice(0, 20); if (v && interests.length < 5 && !interests.includes(v)) { interests.push(v); drawChips(); } $("int").value = ""; } };
$("age").onchange = refreshGo;
$("sc").onclick = () => { if (!safety) { sys("Safety code isn’t ready yet."); return; } sys("🔐 Safety code: " + safety + ". Compare it with your partner through a different channel, outside this chat. If it matches, nobody is intercepting your messages."); };
$("go").onclick = find; $("next").onclick = () => { endCall(false); send({ t: "next" }); find(); };
$("cancel").onclick = () => { send({ t: "next" }); toHome(); };
$("f").onsubmit = e => { e.preventDefault(); const v = $("t").value.trim(); if (!v || $("t").disabled) return; $("t").value = ""; addMsg(v, true); enc({ k: "msg", x: v.slice(0, 500) }); };
$("t").oninput = () => { if (aes && Date.now() - tSent > 2000) { tSent = Date.now(); enc({ k: "typing" }); } };
$("rev").onclick = () => { $("nm").hidden = !$("nm").hidden; if (!$("nm").hidden) $("rn").focus(); };
$("rs").onclick = () => { const n = $("rn").value.trim().slice(0, 30); if (!n || !aes) return; enc({ k: "name", x: n }); sys("You shared your name: " + n); $("rn").value = ""; $("nm").hidden = true; };
$("rep").onclick = () => {
  if (!repArmed) { repArmed = true; $("rep").textContent = "Confirm"; $("rep").className = "warn"; setTimeout(() => { if (repArmed) { repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost"; } }, 4000); return; }
  send({ t: "report", reason: "abuse", evidence: recent.join(" | ") }); repArmed = false; find();
};
$("tools").append(...[["🎲 Icebreaker", () => { $("t").value = ICE[Math.random() * ICE.length | 0]; $("t").focus(); }], ...REACT.map(r => [r, () => { if (aes) { addMsg(r, true); enc({ k: "msg", x: r }); } }])]
  .map(([l, f]) => { const b = document.createElement("button"); b.className = "ghost"; b.textContent = l; b.onclick = f; return b; }));
initCaptcha();
connect();
