"use strict";
// MaskChat client — by Md Obaydulla · Webora Digital
const $ = id => document.getElementById(id);
const CFG = window.CFG || {};
const pick = a => a[Math.random() * a.length | 0];
const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Language (Bangla first) ----------
let lang = "bn"; try { lang = localStorage.getItem("mc_lang") || "bn"; } catch {}
if (lang !== "bn" && lang !== "en") lang = "bn";
const L = {
  bn: {
    tag: "বাংলাদেশের সবার জন্য আড্ডা! অচেনা বন্ধুর সাথে চ্যাট করুন, অথবা নিজের রুম খুলে সবাইকে নিয়ে গল্প করুন। সাইন-আপ লাগবে না।",
    connecting: "সংযোগ হচ্ছে…", onl: n => n + " জন এখন অনলাইনে", reconnecting: "আবার সংযোগ হচ্ছে…",
    nickPh: "আপনার ডাকনাম (ঐচ্ছিক)", intPh: "আগ্রহ লিখে Enter চাপুন (যেমন: ক্রিকেট)",
    agePre: "আমার বয়স ১৮+ এবং আমি", terms: "শর্তাবলি", and: "ও", privacy: "গোপনীয়তা নীতি", agePost: "মেনে নিচ্ছি",
    go: "অচেনা কারো সাথে চ্যাট ✨", rooms: "💬 চ্যাট রুম",
    f1: "🕶️ পরিচয় গোপন", f2: "🔐 নিরাপদ চ্যাট", f3: "💬 চ্যাট রুম", f4: "⏭️ যখন খুশি স্কিপ", f5: "🚩 রিপোর্ট ও ব্লক",
    warn: "অচেনা কারো সাথে পাসওয়ার্ড, ঠিকানা বা টাকাপয়সার তথ্য শেয়ার করবেন না। আমরা কোনো মেসেজ সেভ করি না।",
    brand: "❤️ তৈরি করেছেন Md Obaydulla · Webora Digital",
    back: "← ফিরে যান", roomsT: "💬 চ্যাট রুম", newRoom: "নতুন রুম খুলুন", rnamePh: "রুমের নাম (যেমন: ক্রিকেট আড্ডা)",
    pubLbl: "সবার জন্য খোলা (লবিতে দেখা যাবে)", create: "রুম খুলুন 🚀", joinRoom: "কোড দিয়ে যোগ দিন", codePh: "রুম কোড", join: "যোগ দিন",
    openRooms: "খোলা রুমসমূহ", noRooms: "এখনো কোনো খোলা রুম নেই। প্রথমটি আপনিই খুলুন! 🎉",
    connectingT: "খুঁজছি…", cancel: "বাতিল", share: "শেয়ার", rnPh: "এই ব্যক্তিকে যে নাম জানাতে চান", typing: "লিখছে…",
    typePh: "কিছু লিখুন…", send: "পাঠান",
    invGo: "রুমে যান →", invite: c => "আপনাকে রুম " + c + "-এ আমন্ত্রণ জানানো হয়েছে 🎉", ageFirst: "আগে বয়স নিশ্চিত করুন (টিক দিন)।",
    next: "পরের ⏭", leave: "ছাড়ুন 🚪",
    lines: ["বাংলাদেশ জুড়ে খুঁজছি… 🇧🇩", "কারো দরজায় কড়া নাড়ছি… 🚪", "একজন মজার মানুষ খুঁজছি… 🎈", "বড় ভাই, ভালো আছেন? একটু অপেক্ষা করুন 😊", "প্রায় হয়ে গেছে… ✨"],
    long: "এখনো খুঁজছি… আরও মানুষ আসছে। বন্ধুকে ইনভাইট করুন, অথবা একটি চ্যাট রুমে ঢুকে পড়ুন! 💌",
    lost: "সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করা হচ্ছে…", capFail: "ভেরিফিকেশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।",
    banned: "বারবার রিপোর্টের কারণে আপনাকে কিছুক্ষণের জন্য ব্লক করা হয়েছে।",
    connected: (n, e) => "আপনি " + n + " " + e + "-এর সাথে যুক্ত হয়েছেন। সালাম দিন! 👋", common: l => "দুজনেরই পছন্দ: " + l + " 🎯",
    securing: "● নিরাপদ করা হচ্ছে…", enc: "● এনক্রিপ্টেড 🔐", leftSt: "● চলে গেছে", leftChat: n => n + " চ্যাট ছেড়ে চলে গেছেন 👋",
    secFail: "চ্যাট নিরাপদ করা যায়নি। “পরের” চাপুন।", sharedName: (p, n) => p + " তার নাম জানিয়েছেন: " + n + " 🪪", youShared: n => "আপনি আপনার নাম জানালেন: " + n,
    safetyNo: "সেফটি কোড এখনো তৈরি হয়নি।", safety: c => "🔐 সেফটি কোড: " + c + "। অন্য কোনো মাধ্যমে (এই চ্যাটের বাইরে) সঙ্গীর সাথে মিলিয়ে নিন। মিললে কেউ আপনাদের মেসেজ আড়ি পাতছে না।",
    confirm: "নিশ্চিত?", ice: "🎲 আইসব্রেকার", hi: "👋 সালাম", emoji: "😊 ইমোজি",
    rstat: (n, c) => "● " + n + " জন • কোড " + c, rwelcome: (n, c) => "আপনি “" + n + "” রুমে ঢুকেছেন। রুম কোড: " + c + " 🎉",
    rwarn: "রুমের মেসেজ এন্ড-টু-এন্ড এনক্রিপ্টেড নয়। ব্যক্তিগত কথা এখানে বলবেন না।",
    rjoin: n => n + " যোগ দিয়েছেন 👋 স্বাগতম!", rleft: n => n + " চলে গেছেন", members: l => "👥 সদস্য: " + l,
    copied: "রুমের লিংক কপি হয়েছে! বন্ধুদের পাঠিয়ে দিন 🔗", copyFail: l => "লিংক কপি করুন: " + l,
    repConfirm: n => "“" + n + "”-কে রিপোর্ট করবেন? তাকে আপনার জন্য মিউটও করা হবে।", repDone: "রিপোর্ট করা হয়েছে এবং মিউট করা হয়েছে। ধন্যবাদ 🙏",
    e_nf: "এই কোডে কোনো রুম পাওয়া যায়নি।", e_full: "রুমটি ভর্তি হয়ে গেছে।", e_slow: "একটু অপেক্ষা করে আবার রুম খুলুন।", e_busy: "এখন অনেক রুম খোলা আছে, একটু পরে চেষ্টা করুন।",
    nudgeT: "চুপচাপ কেন? শুরু করুন: ", nudgeBtn: "লিখে দিন",
    startT: "💡 কথা শুরু করতে পারেন এভাবে: ", startBtn: "লিখে দিন",
    greets: ["বড় ভাই, ভালো আছেন? 😊", "আপু, কেমন আছেন? 🌸", "দোস্ত, কী খবর? 😎", "ভাইয়া, চা খেয়েছেন? ☕", "আসসালামু আলাইকুম! 👋", "কী অবস্থা, মামা? 😄", "আপনি কোন জেলার মানুষ? 🇧🇩", "আজকের দিন কেমন কাটলো? 🌤️"],
    ices: ["চা না কফি — আপনি কোনটা? ☕", "কাচ্চি না তেহারি? 🍛", "আপনার প্রিয় ক্রিকেটার কে? 🏏", "বৃষ্টির দিনে খিচুড়ি না ভুনা? 🌧️", "আপনি কোন জেলা থেকে? 🇧🇩", "ইলিশ নাকি রুই — কোনটা সেরা? 🐟", "শেষ কোন সিনেমা বা সিরিজ দেখেছেন? 🎬", "একটা মজার ঘটনা বলুন! 😂", "গ্রামের কোন স্মৃতিটা সবচেয়ে বেশি মনে পড়ে? 🌾"],
    adj: ["দুষ্টু", "ঘুমকাতুরে", "মহাজাগতিক", "হাসিখুশি", "সাহসী", "তুলতুলে", "রহস্যময়", "মজাদার", "শান্ত", "বুনো", "পাগলাটে", "ভাগ্যবান"],
    ani: ["পান্ডা", "শিয়াল", "পেঁচা", "কোয়ালা", "বাঘ", "পেঙ্গুইন", "ব্যাঙ", "ইউনিকর্ন", "অক্টোপাস", "লামা", "ভোঁদড়", "ড্রাগন"],
    fun: [["🛺", "টুংটুং! রিকশা আসছে"], ["🐢", "ধীরে ভাই, ধীরে…"], ["🐔", "কোক-কর-কো!"], ["🐐", "ম্যাঁ-ম্যাঁ"], ["🏏", "ছক্কা!"], ["🍛", "বিরিয়ানি!"], ["☕", "চা-বিরতি"], ["🐟", "ইলিশ!"], ["🕺", "নাচো!"], ["🚲", "ট্রিং ট্রিং"], ["🦆", "প্যাক প্যাক"], ["🥭", "আম!"], ["🤣", "হাহাহা"], ["🚂", "ছুক ছুক"], ["🐯", "হালুম!"]]
  },
  en: {
    tag: "A hangout for everyone in Bangladesh! Chat with a stranger, or open your own room and talk with a crowd. No sign-up needed.",
    connecting: "connecting…", onl: n => n + " people online now", reconnecting: "reconnecting…",
    nickPh: "Your nickname (optional)", intPh: "Add interests and press Enter (e.g. cricket)",
    agePre: "I am 18 or older and agree to the", terms: "Terms", and: "and", privacy: "Privacy Policy", agePost: "",
    go: "Chat with a stranger ✨", rooms: "💬 Chat rooms",
    f1: "🕶️ Anonymous", f2: "🔐 Secure chat", f3: "💬 Chat rooms", f4: "⏭️ Skip anytime", f5: "🚩 Report & block",
    warn: "Never share passwords, addresses or money details with strangers. We do not save any messages.",
    brand: "❤️ Built by Md Obaydulla · Webora Digital",
    back: "← Back", roomsT: "💬 Chat rooms", newRoom: "Open a new room", rnamePh: "Room name (e.g. Cricket adda)",
    pubLbl: "Public (listed in the lobby)", create: "Open room 🚀", joinRoom: "Join with a code", codePh: "Room code", join: "Join",
    openRooms: "Open rooms", noRooms: "No open rooms yet. Be the first to open one! 🎉",
    connectingT: "Searching…", cancel: "Cancel", share: "Share", rnPh: "Name to share with this person", typing: "typing…",
    typePh: "Say something nice…", send: "Send",
    invGo: "Go to room →", invite: c => "You are invited to room " + c + " 🎉", ageFirst: "Please confirm your age first (tick the box).",
    next: "Next ⏭", leave: "Leave 🚪",
    lines: ["Searching all over Bangladesh… 🇧🇩", "Knocking on someone’s door… 🚪", "Finding someone fun… 🎈", "Hey friend, how are you? Hang on a moment 😊", "Almost there… ✨"],
    long: "Still searching… more people join every minute. Invite a friend, or hop into a chat room! 💌",
    lost: "Connection lost. Reconnecting…", capFail: "Verification failed. Please try again.",
    banned: "You have been temporarily blocked after repeated reports.",
    connected: (n, e) => "You’re connected with " + n + " " + e + ". Say hi! 👋", common: l => "You both like: " + l + " 🎯",
    securing: "● securing chat…", enc: "● encrypted 🔐", leftSt: "● left", leftChat: n => n + " left the chat 👋",
    secFail: "Could not secure this chat. Press Next.", sharedName: (p, n) => p + " shared their name: " + n + " 🪪", youShared: n => "You shared your name: " + n,
    safetyNo: "Safety code isn’t ready yet.", safety: c => "🔐 Safety code: " + c + ". Compare it with your partner through a different channel, outside this chat. If it matches, nobody is intercepting your messages.",
    confirm: "Sure?", ice: "🎲 Icebreaker", hi: "👋 Greet", emoji: "😊 Emoji",
    rstat: (n, c) => "● " + n + " here • code " + c, rwelcome: (n, c) => "You joined “" + n + "”. Room code: " + c + " 🎉",
    rwarn: "Room messages are not end-to-end encrypted. Don’t share private things here.",
    rjoin: n => n + " joined 👋 welcome!", rleft: n => n + " left", members: l => "👥 Members: " + l,
    copied: "Room link copied! Send it to your friends 🔗", copyFail: l => "Copy this link: " + l,
    repConfirm: n => "Report “" + n + "”? They will also be muted for you.", repDone: "Reported and muted. Thank you 🙏",
    e_nf: "No room found with this code.", e_full: "This room is full.", e_slow: "Please wait a moment before opening another room.", e_busy: "Many rooms are open right now. Try again soon.",
    nudgeT: "Too quiet! Try: ", nudgeBtn: "Type it",
    startT: "💡 You could start with: ", startBtn: "Type it",
    greets: ["Hey bro, how are you? 😊", "Hi! How’s your day going? 🌸", "What’s up, friend? 😎", "Assalamu alaikum! 👋", "Which part of Bangladesh are you from? 🇧🇩", "Tea or coffee? ☕"],
    ices: ["Tea or coffee — which one are you? ☕", "Kacchi or tehari? 🍛", "Who is your favourite cricketer? 🏏", "Khichuri on a rainy day, yes or no? 🌧️", "Which district are you from? 🇧🇩", "Ilish or rui — which is the best? 🐟", "What was the last movie or series you watched? 🎬", "Tell me something funny! 😂", "What do you miss most about village life? 🌾"],
    adj: ["Sneaky", "Sleepy", "Cosmic", "Jolly", "Brave", "Fuzzy", "Mystic", "Zesty", "Chill", "Wild", "Silly", "Lucky"],
    ani: ["Panda", "Fox", "Owl", "Koala", "Tiger", "Penguin", "Frog", "Unicorn", "Octopus", "Llama", "Otter", "Dragon"],
    fun: [["🛺", "Tung-tung! Rickshaw coming"], ["🐢", "Slow down, bro…"], ["🐔", "Cock-a-doodle-doo!"], ["🐐", "Meh-eh-eh"], ["🏏", "SIX!"], ["🍛", "Biryani!"], ["☕", "Chai break"], ["🐟", "Ilish!"], ["🕺", "Dance!"], ["🚲", "Ting ting"], ["🦆", "Quack quack"], ["🥭", "Mango!"], ["🤣", "Hahaha"], ["🚂", "Choo choo"], ["🐯", "Roar!"]]
  }
};
const t = (k, ...a) => { const v = L[lang][k] !== undefined ? L[lang][k] : L.en[k]; return typeof v === "function" ? v(...a) : v; };
const ANI_EMOJI = ["🐼", "🦊", "🦉", "🐨", "🐯", "🐧", "🐸", "🦄", "🐙", "🦙", "🦦", "🐲"];
const REACT = ["😂", "❤️", "👍", "😮", "🔥", "🎉"];
const EMO = "😀 😂 🤣 😊 😍 🥰 😎 🤩 😜 🤔 😅 😭 😡 🥺 😴 🤗 🙏 🤲 👍 👏 🙌 💪 🤝 ✌️ 👋 ❤️ 💙 💚 🔥 ✨ 🎉 🎂 🌹 🌧️ ☀️ 🌙 ☕ 🍛 🐟 🥭 🍚 🏏 ⚽ 🎬 🎵 📱 🛺 🚲 🇧🇩 🐯 🐐 🐔 🦆 🐢 🙈 💯".split(" ");
const KW = [
  [/biryani|biriyani|kacchi|kachchi|বিরিয়ানি|কাচ্চি/i, "🍛"],
  [/cricket|chhokka|chokka|shakib|ক্রিকেট|ছক্কা|সাকিব/i, "🏏"],
  [/ilish|hilsa|ইলিশ/i, "🐟"],
  [/(^|\s)(cha|tea|চা)(?=$|[\s!?.,])/i, "☕"],
  [/haha|hehe|lol|হাহা|হা হা/i, "🤣"],
  [/brishti|rain|বৃষ্টি/i, "🌧️"],
  [/aam|mango|আম(?=$|[\s!?.,])/i, "🥭"]
];

let token = null, cfW = null, verified = false, myPub = "", safety = "";
let ws, backoff = 1000, state = "home", mode = "dm", interests = [], kp, aes, pending = [], peerAlias, myAlias = [0, 0], recent = [], typT, lineT, repArmed = false, tSent = 0;
let room = null, muted = new Set(), roomRecent = [], pendingRoom = null, listT = null, nudgeT = null, nudges = 0, lastAct = 0, lastFun = 0, kwAt = 0, prevKw = [];

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const alias = a => ({ name: L[lang].adj[a[0]] + " " + L[lang].ani[a[1]], emoji: ANI_EMOJI[a[1]], hue: (a[0] * 30 + a[1] * 17) % 360 });
const myNick = () => $("nick").value.trim().slice(0, 20) || alias(myAlias).name;
const ageOk = () => $("age").checked;
const wsOpen = () => !!(ws && ws.readyState === 1);
const canGo = () => ageOk() && wsOpen() && (!CFG.turnstile || verified || token);

function show(n) {
  state = n;
  document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === "s-" + n));
  clearInterval(listT);
  if (n === "rooms") { send({ t: "rlist" }); listT = setInterval(() => send({ t: "rlist" }), 8000); }
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i]").forEach(e => { e.textContent = t(e.dataset.i); });
  document.querySelectorAll("[data-ip]").forEach(e => { e.placeholder = t(e.dataset.ip); });
  $("lang").textContent = lang === "bn" ? "English" : "বাংলা";
  $("gr").textContent = pick(L[lang].greets);
  if (!wsOpen()) $("onl").textContent = t("connecting"); else setOnline(online);
  $("next").textContent = t(mode === "room" ? "leave" : "next");
  $("inv").hidden = !pendingRoom; if (pendingRoom) $("invt").textContent = t("invite", pendingRoom);
  buildTools();
}
let online = 0;
function setOnline(n) { online = n; $("onl").textContent = t("onl", n); }

// ---------- Connection ----------
function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { backoff = 1000; refreshGo(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  ws.onclose = () => {
    verified = false; token = null; if (cfW && window.turnstile) turnstile.reset(cfW); $("cf").hidden = false;
    refreshGo(); $("onl").textContent = t("reconnecting");
    if (state !== "home") toHome(t("lost"));
    setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000);
  };
}
function toHome(msg) {
  clearInterval(lineT); clearInterval(nudgeT); aes = null; room = null; mode = "dm"; $("fun").textContent = "";
  show("home"); $("homeMsg").textContent = msg || ""; $("next").textContent = t("next");
}
function refreshGo() {
  $("go").disabled = !canGo();
  $("rmb").disabled = !(ageOk() && wsOpen());
  $("rc").disabled = $("rj").disabled = !canGo();
  $("invgo").disabled = !canGo();
}

async function handle(m) {
  if (m.t === "hello") { myAlias = m.me; setOnline(m.online); }
  else if (m.t === "online") setOnline(m.n);
  else if (m.t === "verified") { verified = true; $("cf").hidden = true; refreshGo(); }
  else if (m.t === "captcha_failed") { token = null; if (cfW && window.turnstile) turnstile.reset(cfW); toHome(t("capFail")); refreshGo(); }
  else if (m.t === "waiting") {
    show("find"); let n = 0; $("fs").textContent = t("lines")[0]; clearInterval(lineT);
    lineT = setInterval(() => { n++; $("fs").textContent = n > 8 ? t("long") : t("lines")[n % t("lines").length]; }, 2500);
  }
  else if (m.t === "matched") await startChat(m);
  else if (m.t === "relay") await onRelay(m.d);
  else if (m.t === "left") { sys(t("leftChat", alias(peerAlias).name)); $("pst").textContent = t("leftSt"); $("t").disabled = true; $("typ").hidden = true; aes = null; }
  else if (m.t === "banned") toHome(t("banned"));
  else if (m.t === "rooms") renderRooms(m.list || []);
  else if (m.t === "rjoined") enterRoom(m);
  else if (m.t === "rmember") onMember(m);
  else if (m.t === "rmsg") onRoomMsg(m);
  else if (m.t === "rerr") { $("roomMsg").textContent = t("e_" + m.e) || ""; if (state === "home") $("homeMsg").textContent = t("e_" + m.e) || ""; }
}

// ---------- Chat shell (shared by 1-on-1 and rooms) ----------
function setMode(m) {
  mode = m; const room_ = m === "room";
  ["sc", "rev", "rep"].forEach(id => $(id).hidden = room_);
  ["mem", "share"].forEach(id => $(id).hidden = !room_);
  $("next").textContent = t(room_ ? "leave" : "next"); $("nm").hidden = true; $("typ").hidden = true; $("ep").hidden = true;
  $("log").textContent = ""; $("fun").textContent = ""; lastAct = Date.now(); nudges = 0; prevKw = [];
  clearInterval(nudgeT);
  nudgeT = setInterval(() => { if (state === "chat" && nudges < 3 && Date.now() - lastAct > 45000) { nudges++; lastAct = Date.now(); sysBtn(t("nudgeT") + "“" + pick(L[lang].greets) + "”", t("nudgeBtn")); } }, 10000);
}
function sys(txt) { const d = document.createElement("div"); d.className = "sys"; d.textContent = txt; $("log").append(d); $("log").scrollTop = 1e9; return d; }
function sysBtn(txt, label) {
  const g = txt.match(/“(.*)”$/); const d = sys(txt); const b = document.createElement("button"); b.type = "button"; b.className = "ghost"; b.textContent = label;
  b.onclick = () => { if (!$("t").disabled) { $("t").value = g ? g[1] : ""; $("t").focus(); } }; d.append(b);
}
function addMsg(txt, me, who) {
  const d = document.createElement("div"); d.className = "m" + (me ? " me" : "");
  if (who && !me) {
    const n = document.createElement("small"); n.className = "rn"; n.textContent = who.nick; n.style.color = "hsl(" + (parseInt(who.id.slice(0, 4), 16) % 360) + " 65% 42%)"; d.append(n);
  }
  d.append(document.createTextNode(txt));
  if (who && !me) {
    const b = document.createElement("button"); b.type = "button"; b.className = "rf"; b.textContent = "🚩"; b.title = "Report";
    b.onclick = () => reportMember(who); d.append(b);
  }
  $("log").append(d); $("log").scrollTop = 1e9; lastAct = Date.now();
}
function greetHint() { sysBtn(t("startT") + "“" + pick(L[lang].greets) + "”", t("startBtn")); }

// ---------- 1-on-1 (end-to-end encrypted) ----------
async function startChat(m) {
  clearInterval(lineT); aes = null; pending = []; recent = []; peerAlias = m.peer; repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost";
  room = null; setMode("dm");
  const p = alias(peerAlias);
  $("pav").textContent = p.emoji; $("pav").style.background = "hsl(" + p.hue + " 70% 85%)";
  $("pn").textContent = p.name; $("pst").textContent = t("securing"); $("t").disabled = true;
  sys(t("connected", p.name, p.emoji));
  if (m.common && m.common.length) sys(t("common", m.common.join(", ")));
  greetHint();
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
      $("pst").textContent = t("enc"); $("t").disabled = false; $("t").focus();
      for (const x of pending) await enc(x); pending = [];
    } catch { sys(t("secFail")); }
  } else if (o.k === "e" && aes) {
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, aes, unb64(o.ct));
      const x = JSON.parse(new TextDecoder().decode(pt));
      if (x.k === "msg") { const s = String(x.x).slice(0, 300); addMsg(s, false); recent.push(s.slice(0, 200)); recent = recent.slice(-10); $("typ").hidden = true; msgFx(s); }
      else if (x.k === "typing") { $("typ").hidden = false; clearTimeout(typT); typT = setTimeout(() => $("typ").hidden = true, 2500); }
      else if (x.k === "name") sys(t("sharedName", alias(peerAlias).name, String(x.x).slice(0, 30)));
    } catch {}
  }
}
async function enc(obj) {
  if (!aes) { pending.push(obj); return; }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(JSON.stringify(obj)));
  send({ t: "relay", d: JSON.stringify({ k: "e", iv: b64(iv), ct: b64(ct) }) });
}
async function safetyCode(a, b) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([a, b].sort().join("|"))));
  const g = []; for (let i = 0; i < 5; i++) g.push(String(((h[i * 3] << 16) | (h[i * 3 + 1] << 8) | h[i * 3 + 2]) % 100000).padStart(5, "0"));
  return g.join(" ");
}
function find() {
  if (!canGo()) return;
  send({ t: "find", interests, token }); token = null;
}

// ---------- Rooms ----------
function renderRooms(list) {
  const box = $("rl"); box.textContent = "";
  if (!list.length) { const p = document.createElement("p"); p.className = "none"; p.textContent = t("noRooms"); box.append(p); return; }
  for (const r of list) {
    const b = document.createElement("button"); b.type = "button"; b.className = "ri";
    const n = document.createElement("b"); n.textContent = "💬 " + r.name; const s = document.createElement("small"); s.textContent = "👥 " + r.n + " · " + r.code;
    b.append(n, s); b.onclick = () => joinRoom(r.code); box.append(b);
  }
}
function joinRoom(code) {
  if (!canGo()) { if (!ageOk()) $("roomMsg").textContent = t("ageFirst"); return; }
  $("roomMsg").textContent = ""; send({ t: "rjoin", code, nick: myNick(), token }); token = null;
}
function createRoom() {
  if (!canGo()) return;
  $("roomMsg").textContent = "";
  send({ t: "rcreate", name: $("rname").value.trim() || (myNick() + (lang === "bn" ? "-এর আড্ডা" : "’s adda")), pub: $("rpub").checked, nick: myNick(), token }); token = null;
}
function enterRoom(m) {
  endCallSafe();
  aes = null; clearInterval(lineT);
  room = { code: m.code, name: m.name, you: m.you, members: new Map((m.members || []).map(x => [x.id, x.nick])) };
  muted = new Set(); roomRecent = [];
  pendingRoom = null; $("inv").hidden = true; try { history.replaceState(null, "", location.pathname); } catch {}
  setMode("room");
  $("pav").textContent = "🏠"; $("pav").style.background = "hsl(150 60% 85%)"; $("pn").textContent = room.name;
  $("pst").textContent = t("rstat", room.members.size, room.code);
  sys(t("rwelcome", room.name, room.code)); sys(t("rwarn")); greetHint();
  $("t").disabled = false; show("chat"); $("t").focus();
}
function endCallSafe() { clearTimeout(typT); }
function onMember(m) {
  if (!room) return;
  if (m.ev === "join") { room.members.set(m.id, m.nick); sys(t("rjoin", m.nick)); }
  else { room.members.delete(m.id); sys(t("rleft", m.nick)); }
  $("pst").textContent = t("rstat", m.n, room.code); lastAct = Date.now();
}
function onRoomMsg(m) {
  if (!room || typeof m.x !== "string") return;
  const me = m.f === room.you;
  if (!me && muted.has(m.f)) return;
  const txt = m.x.slice(0, 300);
  addMsg(txt, me, { id: String(m.f), nick: String(m.nick).slice(0, 20) });
  if (!me) { roomRecent.push({ f: m.f, x: txt.slice(0, 200) }); roomRecent = roomRecent.slice(-60); }
  msgFx(txt);
}
function reportMember(w) {
  if (!room || !confirm(t("repConfirm", w.nick))) return;
  send({ t: "rreport", who: w.id, reason: "abuse", evidence: roomRecent.filter(x => x.f === w.id).slice(-10).map(x => x.x).join(" | ") });
  muted.add(w.id); sys(t("repDone"));
}
function leaveRoom() { send({ t: "rleave" }); room = null; clearInterval(nudgeT); $("fun").textContent = ""; show("rooms"); }

// ---------- Funny things running through the chat box ----------
function run(emoji, word) {
  const f = $("fun"); if (reduce || !f || f.children.length > 6) return;
  const w = f.clientWidth, h = f.clientHeight; if (!w) return;
  const d = document.createElement("div"); d.className = "fx"; const rtl = Math.random() < .5;
  d.style.top = (10 + Math.random() * Math.max(h - 90, 20)) + "px";
  d.style.setProperty("--a", (rtl ? w + 20 : -240) + "px"); d.style.setProperty("--b", (rtl ? -240 : w + 20) + "px");
  d.style.setProperty("--d", (5 + Math.random() * 3) + "s");
  const e = document.createElement("span"); e.className = "fe"; e.textContent = emoji;
  const wd = document.createElement("span"); wd.className = "fw"; wd.textContent = word;
  d.append(e, wd); f.append(d); d.onanimationend = ev => { if (ev.target === d) d.remove(); }; setTimeout(() => d.remove(), 12000);
}
function rain(emoji, n) {
  const f = $("fun"); if (reduce || !f || f.children.length > 10) return;
  const h = f.clientHeight; if (!h) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span"); s.className = "rain"; s.textContent = emoji;
    s.style.left = (4 + Math.random() * 88) + "%"; s.style.setProperty("--d", (1.6 + Math.random() * 1.4) + "s"); s.style.setProperty("--h", (h + 70) + "px"); s.style.animationDelay = (i * 0.12) + "s";
    f.append(s); setTimeout(() => s.remove(), 4500);
  }
}
function typingFx(v) {
  const now = Date.now();
  if (now - lastFun > 8000 && Math.random() < .35) { lastFun = now; const [e, w] = pick(L[lang].fun); run(e, w); }
  const cur = KW.filter(([r]) => r.test(v)).map(k => k[1]);
  const fresh = cur.filter(e => !prevKw.includes(e)); prevKw = cur;
  if (fresh.length && now - kwAt > 4000) { kwAt = now; rain(fresh[0], 8); }
}
function msgFx(txt) {
  const s = txt.trim();
  if (REACT.includes(s)) { rain(s, 7); return; }
  const now = Date.now(); if (now - kwAt < 4000) return;
  const k = KW.find(([r]) => r.test(s)); if (k) { kwAt = now; rain(k[1], 7); }
}

// ---------- Toolbar & emoji ----------
function insertAtEnd(s) { if ($("t").disabled) return; const el = $("t"); if (el.value.length + s.length <= el.maxLength) el.value += s; el.focus(); }
function buildTools() {
  const items = [
    [t("emoji"), () => { $("ep").hidden = !$("ep").hidden; }],
    [t("hi"), () => { if (!$("t").disabled) { $("t").value = pick(L[lang].greets); $("t").focus(); } }],
    [t("ice"), () => { if (!$("t").disabled) { $("t").value = pick(L[lang].ices); $("t").focus(); } }],
    ...REACT.map(r => [r, () => { if (mode === "room") { if (room) send({ t: "rmsg", x: r }); } else if (aes) { addMsg(r, true); enc({ k: "msg", x: r }); msgFx(r); } }])
  ];
  $("tools").textContent = "";
  items.forEach(([l, f]) => { const b = document.createElement("button"); b.type = "button"; b.className = "ghost"; b.textContent = l; b.onclick = f; $("tools").append(b); });
}
EMO.forEach(e => { const b = document.createElement("button"); b.type = "button"; b.textContent = e; b.onclick = () => insertAtEnd(e); $("ep").append(b); });

// ---------- Captcha ----------
function initCaptcha() {
  if (!CFG.turnstile) return;
  window.onTs = () => { cfW = turnstile.render("#cf", { sitekey: CFG.turnstile, callback: tk => { token = tk; refreshGo(); }, "expired-callback": () => { token = null; refreshGo(); }, "error-callback": () => { token = null; refreshGo(); } }); };
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTs"; s.async = true; document.head.append(s);
}

// ---------- Wiring ----------
function drawChips() { $("chips").textContent = ""; interests.forEach((i, n) => { const s = document.createElement("span"); s.textContent = i + " ✕"; s.onclick = () => { interests.splice(n, 1); drawChips(); }; $("chips").append(s); }); }
$("int").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const v = $("int").value.trim().toLowerCase().slice(0, 20); if (v && interests.length < 5 && !interests.includes(v)) { interests.push(v); drawChips(); } $("int").value = ""; } };
$("age").onchange = refreshGo;
$("lang").onclick = () => { lang = lang === "bn" ? "en" : "bn"; try { localStorage.setItem("mc_lang", lang); } catch {} applyLang(); };
$("go").onclick = find;
$("rmb").onclick = () => { $("roomMsg").textContent = ""; show("rooms"); };
$("rback").onclick = () => show("home");
$("rc").onclick = createRoom;
$("rj").onclick = () => joinRoom($("rcode").value);
$("rcode").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); joinRoom($("rcode").value); } };
$("rr").onclick = () => send({ t: "rlist" });
$("invgo").onclick = () => { if (!ageOk()) { $("homeMsg").textContent = t("ageFirst"); return; } if (pendingRoom) joinRoom(pendingRoom); };
$("cancel").onclick = () => { send({ t: "next" }); toHome(); };
$("next").onclick = () => { if (mode === "room") leaveRoom(); else { send({ t: "next" }); find(); } };
$("sc").onclick = () => { if (!safety) { sys(t("safetyNo")); return; } sys(t("safety", safety)); };
$("mem").onclick = () => { if (room) sys(t("members", [...room.members.values()].join(", "))); };
$("share").onclick = async () => {
  if (!room) return; const link = location.origin + "/#r=" + room.code;
  try { await navigator.clipboard.writeText(link); sys(t("copied")); } catch { sys(t("copyFail", link)); }
};
$("f").onsubmit = e => {
  e.preventDefault(); const v = $("t").value.trim(); if (!v || $("t").disabled) return; $("t").value = ""; prevKw = []; $("ep").hidden = true;
  if (mode === "room") { send({ t: "rmsg", x: v.slice(0, 300) }); return; }
  addMsg(v, true); enc({ k: "msg", x: v.slice(0, 300) }); msgFx(v);
};
$("t").oninput = () => {
  const v = $("t").value; typingFx(v);
  if (mode === "dm" && aes && Date.now() - tSent > 2000) { tSent = Date.now(); enc({ k: "typing" }); }
};
$("rev").onclick = () => { $("nm").hidden = !$("nm").hidden; if (!$("nm").hidden) $("rn").focus(); };
$("rs").onclick = () => { const n = $("rn").value.trim().slice(0, 30); if (!n || !aes) return; enc({ k: "name", x: n }); sys(t("youShared", n)); $("rn").value = ""; $("nm").hidden = true; };
$("rep").onclick = () => {
  if (!repArmed) { repArmed = true; $("rep").textContent = t("confirm"); $("rep").className = "warn"; setTimeout(() => { if (repArmed) { repArmed = false; $("rep").textContent = "🚩"; $("rep").className = "ghost"; } }, 4000); return; }
  send({ t: "report", reason: "abuse", evidence: recent.join(" | ") }); repArmed = false; find();
};

// Room invite link: https://your-site/#r=ABCDE
const hm = location.hash.match(/^#r=([A-Za-z0-9]{5})$/);
if (hm) pendingRoom = hm[1].toUpperCase();
setInterval(() => { if (state === "home") { const g = $("gr"); g.style.animation = "none"; void g.offsetWidth; g.style.animation = ""; g.textContent = pick(L[lang].greets); } }, 5000);
applyLang();
initCaptcha();
connect();
