# 🐮 কিরে গরু (Kire Goru)

A cute, anonymous 1-on-1 text chat for making friends and practising English, made mainly for Bangladeshi people.
Built with 💗 by **MD Obaydulla · Webora Digital**.

## Features
- Tap the cow to be matched with a random stranger (optional topics like "english practice", "cricket", "bangla adda")
- Everyone is anonymous (random names like "Sleepy Goru"); share your real name only if you want to (🪪)
- End-to-end encrypted chat, files up to 5 MB, ✓✓ Seen receipts, report & block (🚩)
- Funny extras: while people type, a rickshaw ("পিপ পিপ! সাইড দিন!") and a cow run through the chat
- Works on phones and desktops

## Run locally
```
npm install
npm start     # http://localhost:3000  (open two tabs to chat with yourself)
```

## Deploy (Render)
Push to GitHub, create a Render **Blueprint** from the repo (`render.yaml`), set `ALLOWED_ORIGINS=https://your-site.onrender.com` in Environment. Optional CAPTCHA: set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` (free Cloudflare Turnstile keys); leave them unset to disable it.

## Security
- Messages and files are encrypted in the browsers (ECDH P-256 + AES-GCM); the server only relays ciphertext and stores nothing.
- IPs are kept only as salted hashes in memory for rate limiting and bans. Strict security headers, message caps, per-IP limits, origin allow-list.
- Edit `terms.html` and `privacy.html` (contact email, retention days) and have a lawyer check them before launch.
