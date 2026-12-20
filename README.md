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

## Voice calls (WebRTC)
Either person can press 📞; the other must accept. Audio is peer-to-peer and encrypted by the browser; the call set-up is sent through the encrypted chat channel.
- Works for most people with the built-in public STUN server. Strict networks/mobile carriers need a **TURN server** (e.g. Cloudflare Calls, Twilio, Metered, or coturn). Set `TURN_URL` (comma-separated `turn:` / `turns:` URLs), `TURN_USER`, `TURN_PASS` in Render > Environment.
- A direct connection reveals each person's IP address to the other. To hide it, use a TURN server and set `FORCE_RELAY=1` (all audio goes through your TURN server; this costs bandwidth).
- TURN credentials set this way are visible to every visitor; use a provider that offers time-limited credentials if abuse is a concern.

## Safety code
The 🔐 button shows a code derived from both users’ encryption keys. If both people see the same code (compared outside the chat), nobody is intercepting the chat.

## Before you launch publicly (important)
- Edit `public/terms.html` and `public/privacy.html`: replace the [bracketed] parts (contact email, country, retention days).
- Add Terms of Service and a Privacy Policy; the site asks users to confirm they are 18+.
- Anonymous chat attracts abuse. Watch the report logs, consider adding CAPTCHA (Cloudflare Turnstile) before "Start", and follow your local laws (illegal content reporting, child safety).
- Key fingerprints are not shown, so a hostile server could in theory swap keys. Add a "safety code" display if you need protection from a malicious operator.
