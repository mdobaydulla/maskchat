# 🎭 MaskChat 🇧🇩

Anonymous chat for Bangladesh, built by **Md Obaydulla · Webora Digital**.

- **Random 1-on-1 chat** with a stranger (end-to-end encrypted).
- **Chat rooms**: open a public or private room, share the code/link, and talk with a group. Text and emoji only.
- **Bangla first** (বাংলা / English toggle), friendly greetings like "বড় ভাই, ভালো আছেন?", and funny things (🛺 🐔 🏏 🍛) that run through the chat box while you type.
- No voice calls, no accounts, no message storage.

## Run locally
```
npm install
npm start        # http://localhost:3000  (open in two browser tabs to try it)
```

## Go live
Any host with Node.js + WebSockets + HTTPS works (Render, Railway, Fly.io, a VPS with Caddy/nginx).

1. Put this folder in a GitHub repo.
2. Create a **Web Service** (e.g. Render): build `npm install`, start `npm start`.
3. Environment variables:
   - `TRUST_PROXY=1` so rate limits use the real visitor IP
   - `ALLOWED_ORIGINS=https://your-domain.com` blocks other sites from using your server
   - optional: `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` (Cloudflare CAPTCHA, free)
4. Add your domain. HTTPS is required.
5. For more than ~5,000 users at once, use a load balancer with sticky sessions and move matching/rooms into Redis.

## Rooms
- Click **চ্যাট রুম** on the home page, then **রুম খুলুন**. Public rooms appear in the lobby; private rooms are joined only by the 5-letter code.
- The 🔗 button copies an invite link like `https://your-site/#r=ABCDE`.
- Limits: 30 people per room, 500 rooms, 300 characters per message, one message per 350 ms. Rooms disappear when empty.
- **Room messages are not end-to-end encrypted** (the server relays them live, never stores them). The app tells users this.
- Moderation: 🚩 next to a message reports that person (and mutes them for you). 3 reports from different people in 24h gives a 1-hour ban.

## How security works
- **1-on-1:** each browser makes an ECDH (P-256) key pair per chat and encrypts with AES-GCM. The 🔐 safety code lets two people verify nobody is in the middle.
- **No storage:** no database or history. IPs are only salted hashes in memory.
- **Hardening:** strict CSP and headers, 16 KB socket limit, per-connection rate limiting, 5 connections per IP, origin allow-list, everything rendered with `textContent` (no HTML injection).

## Before you launch publicly
- Edit `terms.html` and `privacy.html`: fill in the [bracketed] parts (contact email, retention days) and have them reviewed under Bangladeshi law.
- Anonymous chat attracts abuse. Watch the report logs, enable the CAPTCHA, and follow local laws on illegal content and child safety.
