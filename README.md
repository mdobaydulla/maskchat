# 🎭 MaskChat

Anonymous 1-on-1 text chat with random strangers worldwide. No accounts, no names (shared only if you choose), end-to-end encrypted.

## Run locally
```
npm install
npm start        # http://localhost:3000  (open in two browser tabs to chat with yourself)
```

## Go live (worldwide)
Any host that supports Node.js + WebSockets and gives you HTTPS works (Render, Railway, Fly.io, a VPS with Caddy/nginx).

1. Put this folder in a GitHub repo.
2. Create a new **Web Service** (e.g. on Render): build `npm install`, start `npm start`.
3. Set environment variables:
   - `TRUST_PROXY=1` (so rate limits use the real visitor IP)
   - `ALLOWED_ORIGINS=https://your-domain.com` (blocks other sites from using your server)
4. Add your domain. HTTPS is required (browser crypto and secure WebSockets need it).
5. For more than ~5,000 users at once, run behind a load balancer with sticky sessions and move matching into Redis.

## How security works
- **End-to-end encryption:** each browser makes an ECDH (P-256) key pair per chat and encrypts messages with AES-GCM. The server only relays ciphertext, so it cannot read chats.
- **No storage:** no database, no message history, no accounts. IPs are kept only as salted hashes in memory.
- **Hardening:** strict CSP and security headers, 8 KB message cap, per-connection rate limiting, 5 connections per IP, origin allow-list, text rendered with `textContent` (no HTML injection).
- **Moderation:** Report 🚩 blocks that person for you, shares your last 10 received messages as evidence (your choice, logged to server output), and 3 reports from different people in 24h gives a 1-hour ban.

## CAPTCHA (Cloudflare Turnstile, free)
1. In the Cloudflare dashboard open Turnstile, add your site, and copy the **Site key** and **Secret key**.
2. In Render > Environment add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET`. If they are not set, the CAPTCHA is skipped.

## Video meetings (like Google Meet, up to 6 people)
- Create an instant or **scheduled** meeting on the home page, then share the link (or add it to Google Calendar / download an .ics file). Meetings are not stored on the server: the title, time and encryption key live in the link (after the `#`), and "Your meetings" is saved on the user's own device.
- In a meeting: camera, mic, screen sharing, group chat with ✓✓ **Seen by** receipts, and file sharing (max 5 MB, end-to-end encrypted).
- Video/audio is peer-to-peer (mesh). 6 people is the practical limit; for bigger classes use an SFU service such as LiveKit.
- Works for most people with the built-in public STUN server. Strict networks/mobile carriers need a **TURN server** (Cloudflare Calls, Twilio, Metered or coturn): set `TURN_URL` (comma-separated), `TURN_USER`, `TURN_PASS` in Render > Environment. `FORCE_RELAY=1` hides IP addresses by sending all media via TURN (costs bandwidth). `MAX_ROOM` changes the room size.
- Anyone with the link can join, and there are no host controls yet (mute/remove). Share links only with people you trust.

## Safety code
The 🔐 button shows a code derived from both users’ encryption keys. If both people see the same code (compared outside the chat), nobody is intercepting the chat.

## Before you launch publicly (important)
- Edit `public/terms.html` and `public/privacy.html`: replace the [bracketed] parts (contact email, country, retention days).
- Add Terms of Service and a Privacy Policy; the site asks users to confirm they are 18+.
- Anonymous chat attracts abuse. Watch the report logs, consider adding CAPTCHA (Cloudflare Turnstile) before "Start", and follow your local laws (illegal content reporting, child safety).
- Key fingerprints are not shown, so a hostile server could in theory swap keys. Add a "safety code" display if you need protection from a malicious operator.
