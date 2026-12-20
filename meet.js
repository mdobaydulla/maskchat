"use strict";
const $ = id => document.getElementById(id);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const CFG = window.CFG || {};
const H = new URLSearchParams(location.hash.slice(1));
const ROOM = H.get("r") || "", KEYS = H.get("k") || "", TITLE = (H.get("t") || "Meeting").slice(0, 80), START = +H.get("s") || 0;
const MAXF = 5 * 1024 * 1024, CH = 16 * 1024, IMG = ["image/png","image/jpeg","image/gif","image/webp"];
const PROMPTS = ["Please introduce yourself: name, city and what you do.","What did you do last weekend?","Describe your dream job in three sentences.","Let’s practise a job interview: tell me about your strengths.","What’s one thing you want to improve in your English?","আজকের topic: your favourite Bangladeshi food. Describe it!","Role-play: you’re calling a customer to confirm an order.","Share a word you learned this week."];
const b64 = u => { const a = new Uint8Array(u); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const unb64u = s => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4));
const rid = () => b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^A-Za-z0-9]/g, "x");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fsz = n => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " KB" : (n / 1048576).toFixed(1) + " MB";
let key = null, ws = null, myId = null, peers = new Map(), local = { stream: null, audio: null, video: null }, scrStream = null;
let micOn = true, camOn = true, myName = "Guest", joined = false, chatOpen = false, unread = 0, q = Promise.resolve();
let sentMsgs = new Map(), seenBy = new Map(), unseen = [], rxf = new Map();

const show = id => document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === id));
const wsend = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
async function seal(o) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(o))); return JSON.stringify({ iv: b64(iv), ct: b64(ct) }); }
async function unseal(d) { try { const o = JSON.parse(d); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, key, unb64(o.ct)))); } catch { return null; } }
const toAll = async o => wsend({ t: "rall", d: await seal(o) });
const toOne = async (id, o) => wsend({ t: "rto", to: id, d: await seal(o) });
function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3500); }
const curVideo = () => scrStream ? scrStream.getVideoTracks()[0] : local.video;
const camState = () => !!(scrStream || (local.video && camOn));

// ---------- Lobby ----------
const dur = ms => { const m = Math.round(ms / 60000); return m < 60 ? m + " min" : m < 1440 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : Math.floor(m / 1440) + " days"; };
function schedTxt() {
  if (!START) { $("ms").textContent = "Instant meeting"; return; }
  const d = START - Date.now(), w = new Date(START).toLocaleString([], { dateStyle: "full", timeStyle: "short" });
  $("ms").textContent = d > 60000 ? w + " · starts in " + dur(d) : w + (d > -3600000 ? " · happening now" : " · started earlier");
}
function updLobby() {
  $("lmic").textContent = !local.audio ? "🎤 No mic" : micOn ? "🎤 Mic on" : "🔇 Mic off"; $("lmic").disabled = !local.audio;
  $("lcam").textContent = !local.video ? "📷 No camera" : camOn ? "📷 Camera on" : "🚫 Camera off"; $("lcam").disabled = !local.video;
  $("pvoff").hidden = !!(local.video && camOn);
}
async function initMedia() {
  const tries = [{ audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 } } }, { audio: true }, { video: true }];
  for (const c of tries) { try { local.stream = await navigator.mediaDevices.getUserMedia(c); break; } catch {} }
  if (local.stream) { local.audio = local.stream.getAudioTracks()[0] || null; local.video = local.stream.getVideoTracks()[0] || null; }
  else $("err").textContent = "Camera/microphone not available. You can still join, watch and chat.";
  $("pv").srcObject = local.stream; updLobby();
}
$("lmic").onclick = () => { micOn = !micOn; if (local.audio) local.audio.enabled = micOn; updLobby(); };
$("lcam").onclick = () => { camOn = !camOn; if (local.video) local.video.enabled = camOn; updLobby(); };
$("join").onclick = () => { myName = ($("nm2").value.trim() || "Guest").slice(0, 30); $("join").disabled = true; $("err").textContent = ""; connect(); };

// ---------- Connection ----------
function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => wsend({ t: "join", room: ROOM });
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } q = q.then(() => onMsg(m)).catch(() => {}); };
  ws.onclose = () => { if (joined) { cleanup(); $("endt").textContent = "Connection lost"; show("m-end"); } else { $("join").disabled = false; if (!$("err").textContent) $("err").textContent = "Could not connect. Please try again."; } };
}
async function onMsg(m) {
  if (m.t === "roomerr") { $("err").textContent = m.r === "full" ? "This meeting is full (max 6 people)." : "Could not join this meeting."; $("join").disabled = false; return; }
  if (m.t === "room") { myId = m.me; joined = true; enterCall(); for (const p of m.peers) { const pe = mkPeer(p.id); await hello(p.id); await offerTo(pe); } return; }
  if (m.t === "peer") { mkPeer(m.id); await hello(m.id); return; }
  if (m.t === "gone") { removePeer(m.id); return; }
  if (m.t === "rfrom") { const o = await unseal(m.d); if (o) await onPeer(m.from, o); }
}
const hello = id => toOne(id, { k: "hello", name: myName, cam: camState(), mic: !!(local.audio && micOn) });
const bcastState = () => toAll({ k: "state", cam: camState(), mic: !!(local.audio && micOn) });

// ---------- Call UI ----------
function enterCall() {
  $("ct").textContent = TITLE; show("m-call");
  addTile("me", true); const v = $("t-me").querySelector("video"); v.srcObject = local.stream; refreshTile("me", myName + " (you)", camState(), !!(local.audio && micOn));
  $("bscr").hidden = !(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia); updBtns(); updCount();
}
function addTile(id, isLocal) {
  const t = el("div", "tile novid"); t.id = "t-" + id; const v = el("video"); v.autoplay = true; v.playsInline = true; if (isLocal) { v.muted = true; v.classList.add("mir"); }
  t.append(v, el("div", "av2"), el("div", "nmx")); $("grid").append(t); return t;
}
function refreshTile(id, name, cam, mic) {
  const t = $("t-" + id); if (!t) return; t.classList.toggle("novid", !cam);
  t.querySelector(".av2").textContent = ((name || "?").trim().charAt(0) || "?").toUpperCase(); t.querySelector(".nmx").textContent = (mic ? "" : "🔇 ") + name;
}
const rt = p => refreshTile(p.id, p.name, p.cam, p.mic);
function updCount() { $("cnt").textContent = (peers.size + 1) + " in meeting"; }
function updBtns() {
  $("bmic").textContent = !local.audio ? "🎤 No mic" : micOn ? "🎤 Mute" : "🔇 Unmute"; $("bmic").className = micOn && local.audio ? "ghost" : "off"; $("bmic").disabled = !local.audio;
  $("bcam").textContent = !local.video ? "📷 No camera" : camOn ? "📷 Camera" : "🚫 Camera off"; $("bcam").className = camOn && local.video ? "ghost" : "off"; $("bcam").disabled = !local.video;
  $("bscr").className = scrStream ? "on" : "ghost"; $("bscr").textContent = scrStream ? "🛑 Stop sharing" : "🖥️ Share";
}
$("bmic").onclick = () => { micOn = !micOn; if (local.audio) local.audio.enabled = micOn; refreshTile("me", myName + " (you)", camState(), micOn); updBtns(); bcastState(); };
$("bcam").onclick = () => { camOn = !camOn; if (local.video) local.video.enabled = camOn; refreshTile("me", myName + " (you)", camState(), !!(local.audio && micOn)); updBtns(); bcastState(); };
function setVideoSender(tr) { peers.forEach(p => { if (p.vs) p.vs.replaceTrack(tr).catch(() => {}); }); }
function localView() { const v = $("t-me").querySelector("video"); v.srcObject = scrStream || local.stream; v.classList.toggle("mir", !scrStream); }
function stopShare() {
  if (!scrStream) return; scrStream.getTracks().forEach(t => t.stop()); scrStream = null;
  setVideoSender(local.video || null); localView(); refreshTile("me", myName + " (you)", camState(), !!(local.audio && micOn)); updBtns(); bcastState();
}
$("bscr").onclick = async () => {
  if (scrStream) { stopShare(); return; }
  try { scrStream = await navigator.mediaDevices.getDisplayMedia({ video: true }); } catch { return; }
  const tr = scrStream.getVideoTracks()[0]; tr.onended = stopShare; setVideoSender(tr); localView();
  refreshTile("me", myName + " (you)", true, !!(local.audio && micOn)); updBtns(); bcastState();
};
$("copy").onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(() => toast("Invite link copied ✓")).catch(() => toast("Copy the address from your browser bar")); };
$("bchat").onclick = () => { chatOpen = !chatOpen; $("side").hidden = !chatOpen; if (chatOpen) { unread = 0; markSeen(); $("ci").focus(); } updChat(); };
const updChat = () => { $("bchat").textContent = "💬 Chat" + (unread ? " (" + unread + ")" : ""); };
function leave() { wsend({ t: "rleave" }); cleanup(); $("endt").textContent = "You left the meeting"; show("m-end"); }
function cleanup() { joined = false; peers.forEach(p => { try { p.pc.close(); } catch {} }); peers.clear(); [local.stream, scrStream].forEach(s => s && s.getTracks().forEach(t => t.stop())); try { ws.close(); } catch {} }
$("bleave").onclick = leave; $("rejoin").onclick = () => location.reload();
addEventListener("pagehide", () => wsend({ t: "rleave" }));

// ---------- Peers (WebRTC mesh; signalling is end-to-end encrypted with the room key) ----------
function rtcCfg() { const c = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }; if (CFG.turn) c.iceServers.push(CFG.turn); if (CFG.relay) c.iceTransportPolicy = "relay"; return c; }
function mkPeer(id) {
  if (peers.has(id)) return peers.get(id);
  const p = { id, name: "Guest", cam: false, mic: false, stream: new MediaStream(), pc: new RTCPeerConnection(rtcCfg()), ice: [], rd: false, vs: null, hi: false }; peers.set(id, p);
  p.pc.onicecandidate = e => { if (e.candidate) toOne(id, { k: "ice", c: e.candidate.toJSON() }); };
  p.pc.ontrack = e => { p.stream.addTrack(e.track); };
  p.pc.onconnectionstatechange = () => { if (p.pc.connectionState === "failed") toast("Could not connect to " + p.name + ". A strict network may need a TURN server."); };
  addTile(id, false).querySelector("video").srcObject = p.stream; rt(p); updCount(); return p;
}
function removePeer(id) { const p = peers.get(id); if (!p) return; try { p.pc.close(); } catch {} peers.delete(id); const t = $("t-" + id); if (t) t.remove(); sysMsg(p.name + " left"); updCount(); }
async function offerTo(p) {
  const a = p.pc.addTransceiver("audio", { direction: "sendrecv" }), v = p.pc.addTransceiver("video", { direction: "sendrecv" });
  await a.sender.replaceTrack(local.audio || null); p.vs = v.sender; await v.sender.replaceTrack(curVideo() || null);
  const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o); await toOne(p.id, { k: "offer", sdp: o.sdp });
}
async function flushIce(p) { p.rd = true; for (const c of p.ice) { try { await p.pc.addIceCandidate(c); } catch {} } p.ice = []; }
const okSdp = s => typeof s === "string" && s.length < 30000;
async function onPeer(from, o) {
  const p = peers.get(from) || mkPeer(from);
  if (o.k === "hello") { p.name = String(o.name || "Guest").slice(0, 30); p.cam = !!o.cam; p.mic = !!o.mic; rt(p); if (!p.hi) { p.hi = true; sysMsg(p.name + " joined"); } }
  else if (o.k === "state") { p.cam = !!o.cam; p.mic = !!o.mic; rt(p); }
  else if (o.k === "offer" && okSdp(o.sdp)) {
    await p.pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
    for (const t of p.pc.getTransceivers()) { t.direction = "sendrecv"; if (t.receiver.track.kind === "audio") await t.sender.replaceTrack(local.audio || null); else { p.vs = t.sender; await t.sender.replaceTrack(curVideo() || null); } }
    await flushIce(p); const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a); await toOne(from, { k: "answer", sdp: a.sdp });
  } else if (o.k === "answer" && okSdp(o.sdp)) { await p.pc.setRemoteDescription({ type: "answer", sdp: o.sdp }); await flushIce(p); }
  else if (o.k === "ice" && o.c && typeof o.c === "object") { if (p.rd) { try { await p.pc.addIceCandidate(o.c); } catch {} } else p.ice.push(o.c); }
  else if (o.k === "msg") { bubble(p.name, String(o.x).slice(0, 500), false); if (o.id) { unseen.push({ id: String(o.id).slice(0, 30), from }); markSeen(); } if (!chatOpen) { unread++; updChat(); } }
  else if (o.k === "seen" && Array.isArray(o.ids)) o.ids.slice(0, 100).forEach(id => seenLabel(String(id), p.name));
  else if (o.k === "fs" || o.k === "fc" || o.k === "fe") rxFile(from, p, o);
}

// ---------- Chat, read receipts, files ----------
function bubble(name, text, me, id) {
  const d = el("div", "m" + (me ? " me" : "")); if (!me) { const w = el("span", "who"); w.textContent = name; d.append(w); }
  const s = el("span"); s.textContent = text; d.append(s);
  if (me) { const st = el("small", "st"); st.textContent = "✓ Sent"; d.append(st); if (id) sentMsgs.set(id, st); }
  $("clog").append(d); $("clog").scrollTop = 1e9; return { d, s };
}
function sysMsg(t) { const d = el("div", "sys"); d.textContent = t; $("clog").append(d); $("clog").scrollTop = 1e9; }
function seenLabel(id, name) {
  const st = sentMsgs.get(id); if (!st) return; let set = seenBy.get(id); if (!set) { set = new Set(); seenBy.set(id, set); } set.add(name);
  st.textContent = set.size >= peers.size && peers.size > 0 ? "✓✓ Seen by all" : "✓✓ Seen by " + set.size; st.title = [...set].join(", "); st.classList.add("seen");
}
function markSeen() {
  if (!chatOpen || document.visibilityState !== "visible" || !unseen.length) return;
  const by = new Map(); unseen.forEach(u => { if (!by.has(u.from)) by.set(u.from, []); by.get(u.from).push(u.id); }); unseen = [];
  by.forEach((ids, from) => toOne(from, { k: "seen", ids: ids.slice(0, 100) }));
}
document.addEventListener("visibilitychange", markSeen); addEventListener("focus", markSeen);
$("cform").onsubmit = e => { e.preventDefault(); const v = $("ci").value.trim(); if (!v) return; $("ci").value = ""; const id = rid(); bubble(myName, v, true, id); toAll({ k: "msg", id, x: v.slice(0, 500) }); };
$("tp").onclick = () => { $("ci").value = PROMPTS[Math.random() * PROMPTS.length | 0]; $("ci").focus(); };
$("att").onclick = () => $("fi").click();
$("fi").onchange = () => { const f = $("fi").files[0]; $("fi").value = ""; if (f) sendFile(f); };
async function sendFile(f) {
  if (f.size > MAXF) { toast("File too large (max 5 MB)"); return; }
  const id = rid(), name = f.name.slice(0, 100), buf = new Uint8Array(await f.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CH));
  const { d, s } = bubble(myName, "📎 " + name + " (" + fsz(f.size) + ")", true, id);
  if (IMG.includes(f.type)) { const im = el("img", "pic"); im.src = URL.createObjectURL(f); d.prepend(im); }
  await toAll({ k: "fs", id, name, size: f.size, type: f.type, n });
  for (let i = 0; i < n; i++) { await toAll({ k: "fc", id, i, x: b64(buf.subarray(i * CH, (i + 1) * CH)) }); s.textContent = "📎 " + name + " — sending " + Math.round((i + 1) / n * 100) + "%"; await sleep(55); }
  await toAll({ k: "fe", id }); s.textContent = "📎 " + name + " (" + fsz(f.size) + ")";
}
function rxFile(from, p, x) {
  const id = from + ":" + String(x.id);
  if (x.k === "fs") {
    const n = +x.n, size = +x.size; if (!(n > 0 && n <= Math.ceil(MAXF / CH) + 1 && size >= 0 && size <= MAXF)) return;
    const name = String(x.name).slice(0, 100) || "file", b = bubble(p.name, "📎 Receiving " + name + "…", false);
    rxf.set(id, { name, size, type: String(x.type), n, chunks: [], got: 0, d: b.d, s: b.s, mid: String(x.id).slice(0, 30), from });
    if (!chatOpen) { unread++; updChat(); }
  } else if (x.k === "fc") {
    const f = rxf.get(id); if (!f || !(x.i >= 0 && x.i < f.n) || f.chunks[x.i] || typeof x.x !== "string") return; f.chunks[x.i] = unb64(x.x); f.got++;
  } else if (x.k === "fe") {
    const f = rxf.get(id); if (!f) return; rxf.delete(id);
    const total = f.chunks.reduce((a, c) => a + (c ? c.length : 0), 0);
    if (f.got !== f.n || total !== f.size) { f.s.textContent = "⚠️ File failed to arrive: " + f.name; return; }
    const img = IMG.includes(f.type), url = URL.createObjectURL(new Blob(f.chunks, { type: img ? f.type : "application/octet-stream" }));
    if (img) { const im = el("img", "pic"); im.src = url; f.d.append(im); }
    const a = el("a"); a.href = url; a.download = f.name.replace(/[\\/:*?"<>|]/g, "_"); a.textContent = "⬇ " + f.name + " (" + fsz(f.size) + ")"; f.s.textContent = ""; f.s.append(a);
    const w = el("small", "st"); w.textContent = "Only open files you trust."; f.d.append(w);
    unseen.push({ id: f.mid, from: f.from }); markSeen();
  }
}

// ---------- Start ----------
(async function init() {
  $("mt").textContent = TITLE; document.title = TITLE + " – MaskChat";
  const bad = t => { $("err").textContent = t; $("join").disabled = true; };
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(ROOM) || KEYS.length < 40) return bad("This meeting link looks incomplete. Ask the host to send it again.");
  if (!window.RTCPeerConnection) return bad("This browser does not support video meetings. Please use Chrome, Edge, Firefox or Safari.");
  try { key = await crypto.subtle.importKey("raw", unb64u(KEYS), "AES-GCM", false, ["encrypt", "decrypt"]); } catch { return bad("This meeting link is not valid."); }
  schedTxt(); setInterval(schedTxt, 30000); await initMedia();
})();
