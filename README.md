# 🎭 MaskChat

Encrypted video calls, live chat, file sharing and scheduled meetings, built for English practice and business. Free plan + **Pro at $20/month**.

## Run locally
```
npm install
DEV_PRO=1 npm start      # http://localhost:3000 – open in two browsers, create two accounts
```
`DEV_PRO=1` lets the Upgrade button grant Pro instantly, without Stripe, for testing. Never set it in production.

## Features
- **Accounts** (email + password, scrypt-hashed). Display name is shown to chat partners.
- **Find a partner**: pick English practice or Business and a level; people with the same goal are matched first.
- **Video calls** (WebRTC, peer-to-peer, 1-to-1) with mute, camera, screen share and chat beside the video.
- **Scheduled meetings** (Pro): title, time, duration → invite link `/m/<code>`, "Add to calendar" (.ics). Guests need a free account. Joining opens 10 min before the start.
- **File sharing**: encrypted in the browser, sent in chunks. Free 2 MB, Pro 25 MB (also enforced on the server by a relay byte cap).
- **Seen receipts**: ✓ Sent → ✓✓ Seen when the message is shown on the partner's visible screen.
- **End-to-end encryption** (ECDH P-256 + AES-GCM) for messages, files and call set-up; safety code 🔐.

## Free vs Pro
| | Free | Pro ($20/mo) |
|---|---|---|
| Video call length | 15 min | Unlimited |
| Video quality | 360p, ~600 kbps | 720p, ~2.5 Mbps |
| Schedule meetings | – | ✔ |
| File size | 2 MB | 25 MB |
Change limits in `server.js` (`FREE_CAP`, `PRO_CAP`, `PRO_PRICE_CENTS`) and `app.js` (`FREE_MIN`, `MAXF`).

## Payments (Stripe)
1. Stripe Dashboard → Developers → API keys → copy the **secret key**.
2. Developers → Webhooks → add endpoint `https://YOUR-DOMAIN/api/webhook` with events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy the **signing secret**.
3. Settings → Billing → Customer portal → enable it (used by "Manage subscription").
4. Set env vars: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_URL=https://YOUR-DOMAIN`.

Stripe is not available for businesses in every country. If you cannot open a Stripe account, use a merchant-of-record such as Paddle or Lemon Squeezy; only the `/api/checkout` and `/api/webhook` handlers in `server.js` need to change.

## Go live
Any Node 18+ host with WebSockets and HTTPS (Render, Railway, Fly.io, VPS).
- Env: `TRUST_PROXY=1`, `ALLOWED_ORIGINS=https://your-domain.com`, `PUBLIC_URL`, the Stripe vars, optional `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET`.
- **Data**: users, sessions and meetings live in `data.json` (`DATA_FILE` to move it). Mount a **persistent disk**, or the data is lost on redeploy. For serious scale, replace the small `db` object with Postgres.
- Single server instance only (matching and rooms are in memory).

## Video calls and TURN
Calls are peer-to-peer using a public STUN server. Strict networks and many mobile carriers need a **TURN server** (without one, some calls will not connect). Set `TURN_URL` (comma-separated `turn:`/`turns:` URLs) and either `TURN_SECRET` (coturn `static-auth-secret`; the server hands out 6-hour credentials, recommended) or `TURN_USER`/`TURN_PASS`. Cameras need HTTPS (or localhost). `FORCE_RELAY=1` routes all media through TURN to hide IP addresses (costs bandwidth). A direct call reveals each person's IP to the other.
Calls are 1-to-1. Group meetings (3+ people) need a media server such as LiveKit.

## Known limits
- The free 15-minute call limit and the file-size limit are enforced in the browser; the server also caps relayed bytes per chat, but it cannot stop media that flows directly between browsers.
- No reminder emails yet (calendar file and invite link only).
- Before launch: fill in the [bracketed] parts of `terms.html` and `privacy.html` and have them reviewed for your country.
