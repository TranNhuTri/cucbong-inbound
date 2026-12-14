# Security rules

Applies to humans and Claude. Enforced where possible by `.claude/hooks/guard.mjs`.

## Secrets
- The AI API key lives in the `settings` DB table only. Never in code, `.env`, logs, fixtures or commits (M4 does not change AI key handling).
- Extension tokens, session ids and invite/reset links are random values stored only as SHA-256 hashes; passwords are stored only as scrypt hashes. The raw value is shown once (token, link) or never kept (password).
- Hosted secrets (Neon connection string, session secret) live only in Render environment variables. Never write a connection string with a password into a file (blocked by `guard.mjs`); use placeholders like `postgresql://USER:PASSWORD@HOST/db`. Rotate them if exposed.
- `.env` is for local development. It holds non-secret config and, at most, the passwords of the local Docker database (a container reachable only from `localhost`, with throwaway data). Never put a production or Neon password in any `.env`, and never reuse a production password locally. Commit `.env.example` (placeholders only), never `.env`.
- The local database has the same two roles as production: `cucbong_migrate` (DDL, used only by `db:migrate`) and `cucbong_app` (row access only, used by the server). Keep the server on `cucbong_app` so missing permissions show up before deploy.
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
- **The extension may reach only three hosts** (its manifest, M4/T5): `*.1688.com` (the order and snapshot pages), the app address fixed at build time (`VITE_SERVER_URL`; a production build must be https and refuses to build without it) and `*.alicdn.com` (product images). Pairing is accepted only from a page on the app's own origin (`event.source === window`, `event.origin === location.origin`, and the address in the message must equal that origin), so a token cannot be pointed at another server. Image downloads are sequential with a random pause and stop at the first 403/429 or non-image answer.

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

Implemented in T3 (`apps/server/src/middleware/`, `auth/`, `services/auth-service.ts`):
- Session cookie `cb_session` (HttpOnly, SameSite=Lax, Secure when `APP_ORIGIN` is https): 7 days idle, 30 days absolute. Passwords: scrypt (`auth/password.ts`), at least 10 characters.
- Sign-in answers the same for an unknown email, a wrong password, no password yet and a disabled account, and still hashes a decoy so timing does not tell them apart. 5 wrong tries per email and 20 per IP in 15 minutes give 429. Counters hold hashes only.
- The extension token works only on `ingest`, `image-plan` and the snapshot lock; a web session does not work on `ingest`. Every other route is session-only.
- Invite and reset links are `<APP_ORIGIN>/invite#<token>`: the token after `#` is never sent to the server or logged; the web app posts it in the body of `/api/auth/set-password`.
- The request log (`request-log.ts`) writes method, route pattern, status, time and user id, never a path with ids, a body, a header or a cookie.
- The AI routes are not exposed in M4 (D4); `PUT /settings` refuses `aiKey`.
- `TRUST_PROXY=true` (Render): the client IP is the **last** `X-Forwarded-For` entry. Check this against Render's real header in T7 before relying on the per-IP limit.
