# M4 detail: shared shop workspace and deploy

Parent: `PLAN.md`. Runs before M2 (SEO): release Excel export to the shop's staff first. **Status: PROPOSED, waiting for the user's review. Nothing here is built.**
**Done when:** 2-3 invited staff sign in to the hosted web app, pair their Chrome extension, import the shop's 1688 orders, see the **same shared order list**, export Excel and download product images per product, on Render + Neon.

## Business model (agreed with the user)
- The tool serves **one shop (Cục Bông)**. Users are the shop's admins/staff who already have access to the shop's 1688 account.
- All users see **the same orders** (a shared workspace). There is no per-user data isolation. What must be isolated is **access**: only invited people can sign in.
- 1688 is the source of truth for orders. Losing imported orders is tolerable (re-import), but data entered by staff in this tool (shipping fee, discounts, edited translations, later approved SEO text) is **not** on 1688 and must be kept safe, so it lives in the database, not on a disk.
- Product images are downloaded **by the extension in the staff member's own browser** from the snapshot page. The server never contacts 1688 (this removes the old "cloud IP blocked" risk).

## Chosen platform (free first)
| Part | Choice | Why / limit that matters |
| --- | --- | --- |
| Server + built web app | **Render** free web service, one service serves API and the web UI | Vercel dropped (Hobby is non-commercial only, and the web is static so it needs no separate host). Free service **sleeps after 15 min idle, wake-up about 1 min**, 750 free hours/month, local disk wiped on sleep or deploy. |
| Database | **Neon** Postgres free | 1 GB per project, 100 CU-hours/month, sleeps after 5 min idle, writes fail (no charge) if 1 GB is exceeded. Text data for one shop is far below this. |
| Extension | Chrome Web Store, **unlisted** | Fallback: zip + "Load unpacked". Developer registration fee: not yet checked. |
| Accounts | Our own email + password sign-in | Neon has no auth product. |

These limits come from the vendors' pages found on 2026-12-13 and can change: re-read both pricing pages before T7. Render's and Neon's terms on commercial use were **not** checked; the user should confirm them.

**Consequences of the free tier, designed for rather than hidden:**
- The first request after idle waits about a minute. The extension and web UI must show "server is waking up" and retry, not fail. No keep-alive pings (Render says that is not the free tier's purpose).
- No local files: the SQLite file, the server image fetcher and the server zip all go away.
- Everything stateful lives in Neon, including sessions, tokens and the snapshot lock.
- Free tier has no managed backup guarantee we rely on: T7 adds a scheduled export of the DB (`pg_dump` to a location the user owns) and a restore test.

## Decisions to confirm (proposed answers)
| # | Question | Proposal |
| --- | --- | --- |
| D1 | Users | Invite-only, up to about 20, one shop. No public sign-up. |
| D2 | Roles | **manager**: create/disable accounts, set the AI key and global settings, delete orders, view the audit log. **staff**: import, edit, export, download images. |
| D3 | Accounts | The manager creates an account and gets a **one-time invite link** (valid 7 days) the person uses to set a password. Password reset works the same way (manager issues a new link). No email service needed in M4. |
| D4 | AI key | Postponed per-user keys. One **global** key, manager-only, stored as today. Watch cost; optional later: per-user daily translation cap. |
| D5 | Database | **Move from SQLite (libsql) to Neon Postgres**, Drizzle `pg-core`. Repositories keep their interfaces; business-rule tests stay unchanged. Postgres driver and test database (in-memory PGlite or a Neon dev branch) are chosen at the start of T2. |
| D6 | Local mode | **Dropped.** One mode only (signed-in, hosted). Local development uses the same code with a dev database. Avoids two auth paths to maintain. |
| D7 | Sign-in | Email + password, `scrypt` hash (Node `crypto`, no new dependency), session cookie (HttpOnly, Secure, SameSite=Lax), sign-in rate limit. Sessions stored in Neon. |
| D8 | Extension auth | One extension token **per user** (shown once, revocable), so actions are attributable and a leaver can be cut off. |
| D9 | Image folder names | Translated Vietnamese product name if it exists, otherwise the original name. **Unconfirmed by the user.** |
| D10 | Billing | None. Internal use. No card is required by Render/Neon free tiers (as far as the pages state). |

## Shared-workspace rules (new business logic, TDD)
- **Dedupe by 1688 order id, globally.** Two people importing the same order update one record.
- **Who/when:** every order and edit stores `importedBy`, `updatedBy`, `updatedAt`.
- **No silent overwrite:** saving an order edit sends the version the editor loaded; if someone saved in between, the server rejects it and the UI says so (optimistic concurrency).
- **Snapshot lock:** one shop-wide lock so two people do not run the snapshot loop at once (it uses the shared 1688 session and risks a captcha). The lock has an owner and an expiry so a closed browser does not block everyone; the manager can release it.
- **Approved content is never overwritten** by re-import (existing rule, unchanged).
- **Delete:** manager only.
- **Audit log:** who imported, edited, exported, deleted, signed in, created or disabled accounts.
- **Disabled user:** sessions and extension token stop working immediately.
- **Shared 1688 account is the shop's matter:** when someone leaves, disable them here and change the 1688 password.

## Image download design (extension side)
Flow: the user opens a product's **snapshot page** → popup button "Tải ảnh" (and "Tải ảnh cả đơn").
1. The extension reads `order_entry_id` from the page URL and asks the server for an **image plan** (server reuses `planImageFolders`: one folder per product in order-line order, snapshot photos first, then description images; returns URLs and target names, never bytes).
2. The extension fetches each image from the 1688 CDN in the user's browser (needs the `*.alicdn.com` host permission), sequentially with a short delay, stopping on 403/captcha.
3. It zips in the browser (small library such as `fflate`) and saves with `chrome.downloads`.
4. Layout: `1688_<orderId>_images.zip` → `01 - <product name>/0.jpg, 1.jpg ...`. The **number prefix keeps folder order equal to order-line order**; names are sanitized (forbidden characters removed, about 60 characters max).
5. "Whole order" repeats this for every product; "this product" does one folder. Failed images are listed to the user, not dropped silently.
6. The server image fetcher, `images.zip` route and server `zip.ts` are deleted afterwards; `planImageFolders` becomes a plan-only endpoint.

## Risks to settle early
- **Cold start vs extension:** an import sent while Render sleeps may time out. T5 adds wake-up handling and idempotent retry (the ingest is already deduped by order id). Real wake-up times are unmeasured: check them on the first deploy (T7) and adjust timeouts.
- **Free-tier numbers** (Render sleep, Neon limits) come from vendor pages and are untested here.
- **`SECURITY.md` and `guard.mjs` conflict with this phase** ("server binds to localhost", "pairing token only in `settings`"). T1 updates them deliberately; neither is bypassed.
- **1688 safety rules do not change:** no auto-login, no calls to 1688 internal APIs, sequential snapshots with delay, stop on captcha. Image fetching from the CDN is a read the user's own browser would do on that page; keep it slow and stop on blocks.
- **Personal data:** orders hold buyer name, phone and address. They now sit in a hosted DB: HTTPS only, no personal data in logs, backups kept private.

## Order and dependencies
```
T1 ─▶ T2 ─▶ T3 ─▶ T4 ─▶ T5 ─▶ T6 ─▶ T7 ─▶ T8
```

## Tasks

### T1. Security rules and core schemas (TDD)
- Update `SECURITY.md` (hosted, HTTPS, sessions, per-user tokens, roles, global AI key manager-only, DB backups) and `guard.mjs` only as far as needed.
- `packages/core`: `User`, `Role`, `Session`, invite, sign-in request/response, extension token, lock, audit event, order version field, image-plan response.
- **Done:** schemas + tests approved by the user.

### T2. Data layer: SQLite → Postgres, shared columns (TDD)
- First, pick the Postgres driver and the test database approach (PGlite vs Neon dev branch); record the choice here.
- Drizzle `pg-core` schema and migrations; add `users`, `sessions`, `invites`, `extension_tokens`, `snapshot_lock`, `audit_log`; add `importedBy`, `updatedBy`, `updatedAt`, `version` to orders.
- Repositories keep their interfaces; **existing business tests stay as they are** (never edited to pass). Add contract tests for dedupe, version conflict, lock expiry.
- One-off script to copy the owner's existing local SQLite orders into Neon (optional; re-import is acceptable).
- **Done:** whole server suite green on Postgres; user approves.

### T3. Auth and API
- Sign-in/out, session middleware, role checks, invite and reset links, disable user, per-user extension token (ingest uses it), sign-in rate limit, CORS limited to the app origin (no wildcard).
- Snapshot lock endpoints, concurrency check on edits, audit writes, image-plan endpoint.
- **Done:** API tests (no session = 401; staff on manager route = 403; disabled user = 401; stale version = 409; lock held = 409).

### T4. Web: sign-in, users, pairing
- Sign-in page, sign-out in the sidebar, manager's users page (create, invite link, disable, reset), audit log view, "Ghép nối tiện ích" button, "who/when" shown on orders, conflict message, "server is waking up" state. Vietnamese labels.
- AI key field visible to the manager only.
- **Done:** user runs the flow on a dev database.

### T5. Extension: pairing, wake-up handling, image download
- Build-time `VITE_SERVER_URL`; pairing from the web button (origin-checked `postMessage`); the manual URL/token form stays only as fallback.
- Wake-up aware requests with retry; lock-aware snapshot loop.
- Image download from the snapshot page (see design above): buttons, CDN fetch, zip, folders by product name, failure report. Add `*.alicdn.com` host permission and review the Web Store justification.
- **Done:** one-click pairing; images arrive in numbered product folders on a real order.

### T6. Remove the server-side image code
- Delete `image-fetcher.ts`, `zip.ts`, the `images.zip` route and the web button that used it; keep `planImageFolders` tests.
- **Done:** typecheck, lint, tests green.

### T7. Deploy and backups
- `render.yaml` (or documented manual setup): build, start command, health check path; secrets only in Render env vars (never in the repo); Neon connection string via env.
- Scheduled DB export and one restore test; runbook `docs/engineering/DEPLOY.md` (update, rollback, add or remove a user, what to do when the free tier limits are hit).
- Measure the real Render wake-up and Neon first-query times on the first deploy and tune extension timeouts; re-read Render/Neon pricing and terms; Chrome Web Store unlisted submission.
- **Done:** the hosted URL works from a clean machine.

### T8. Acceptance with real staff
- 2-3 staff: sign in, pair, import, snapshots, translate, Excel, image download per product and whole order, edit conflict, lock, sign-out, disabled-account check, backup restore.
- Fix issues, mark M4 done. **Done:** the user accepts.

## Out of M4
SEO generation (M2, on the same shared model), public sign-up, billing, per-user AI keys, email delivery, SSO, Shopee bulk-upload template (Phase 2).
