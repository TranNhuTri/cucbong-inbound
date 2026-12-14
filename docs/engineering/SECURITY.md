# Security rules

Applies to humans and Claude. Enforced where possible by `.claude/hooks/guard.mjs`.

## Secrets
- The AI API key lives in the `settings` DB table only. Never in code, `.env`, logs, fixtures or commits (M4 does not change AI key handling).
- Extension tokens, session ids and invite/reset links are random values stored only as SHA-256 hashes; passwords are stored only as scrypt hashes. The raw value is shown once (token, link) or never kept (password).
- Hosted secrets (Neon connection string, session secret) live only in Render environment variables. Never write a connection string with a password into a file (blocked by `guard.mjs`); use placeholders like `postgresql://USER:PASSWORD@HOST/db`. Rotate them if exposed.
- `.env` is for local development and holds non-secret config only. Commit `.env.example`, never `.env`.
- Mask secrets in the UI and in logs.

## Personal data
- Real 1688 samples (order JSON, snapshot HTML) contain names, addresses, phones (the forwarding warehouse's contact). Keep unmasked ones in `apps/server/test/fixtures/raw/` (gitignored). Only masked copies go in `apps/server/test/fixtures/1688/`.
- `data/` and `*.db` are never committed or read by Claude.

## 1688 account safety
- Never store the 1688 password or auto-login.
- Never call 1688 internal APIs; only read responses the page itself requested.
- Never auto add-to-cart, order, or pay.
- Snapshots: only for the viewed order, sequential with delay, stop on captcha.
- Claude must not fetch `1688.com` from the shell or web tools.

## Data minimization
- Contact fields (name, phone, address, receiver) are removed from the raw order JSON **before it is stored** (`redactOrderPayload` in `parsers/1688/`, built in M4/T2). Nothing needs them.
- Images are downloaded by the extension in the user's browser; the server never contacts 1688 or its CDN.

## Server (hosted, M4)
- HTTPS only. Sessions use an HttpOnly, Secure, SameSite=Lax cookie; idle and absolute expiry.
- Roles: **manager** (accounts, global settings, delete orders, release the snapshot lock) and **staff** (import, edit, export, images). No public sign-up; accounts are created by invite link, valid 48 hours, one-time.
- CORS allows only the app's own origin, never `*`. Every state-changing request that uses the cookie must carry an `Origin` equal to the app origin, otherwise 403. Extension requests use the bearer token instead of the cookie.
- Sign-in attempts are rate limited per email and per IP; the counters live in the database so a restart does not reset them.
- A disabled user's sessions and extension token stop working immediately.
- Logging: never log request bodies, headers, cookies, emails, tokens or raw payloads; log ids only (Render shows logs unredacted).
- Database: two roles, the app role has no DDL rights; `sslmode=require`; long generated passwords.
- Deploy only from `main`, merged by pull request with CI green. Keep the Render workspace to the owner only.
- No scheduled DB backup (decision D13): the exported Excel is the record. Vendor limits and the risk register: `docs/plan/M4-MULTI-USER-DEPLOY.md`.
- Validate all input with the Zod schemas in `packages/core`.

*(until M4 ships)* the local server still binds to `localhost`, uses one shared pairing token in `settings` and refuses origins other than localhost and the extension (`app.ts`).
