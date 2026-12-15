# M4 detail: shared shop workspace and deploy

Parent: `PLAN.md`. Runs before M2 (SEO): release Excel export to the shop's staff first. **Status (2026-12-15): M4 is DONE. T1-T7 accepted and merged; T8 (acceptance with real staff) reported complete by the user on 2026-12-15. The extension is submitted to the Chrome Web Store (unlisted) and waits for Google's review. Next milestone: M2 (SEO content through an MCP server), see `M2-SEO-CONTENT.md`.**
**Revision 2:** (1) AI key and AI settings are out of M4, they are discussed and built in M2; (2) new section "Data security on the free platforms" with data minimization and new decisions D11-D14; (3) DB backups de-scoped (D13): the exported Excel is the shop's record, the DB is a working store; (4) user answers of 2026-12-14: D9, D11, D12, D14 confirmed; extra hardening D15-D19 added; the 1688 delivery contact is the forwarding warehouse's; no translation in M4 (product names stay Chinese); (5) user decision of 2026-12-14: the **audit log is dropped from M4** (D20), the snapshot lock stays.
**Done when:** 2-3 invited staff sign in to the hosted web app, pair their Chrome extension, import the shop's 1688 orders, see the **same shared order list**, export Excel and download product images per product, on Render + Neon.

## Business model (agreed with the user)
- The tool serves **one shop (Cục Bông)**. Users are the shop's admins/staff who already have access to the shop's 1688 account.
- All users see **the same orders** (a shared workspace). There is no per-user data isolation. What must be isolated is **access**: only invited people can sign in.
- 1688 is the source of truth for orders. The tool's output is the **Excel file**, and the exported Excel (with the staff-entered shipping fee, discounts and edited translations) is the shop's record of each order. The database is a **working store**, not an archive: losing it is tolerable (re-import from 1688, re-enter inputs from the last Excel). It lives in Neon only because Render has no persistent disk. (M2 re-checks this when approved SEO text is added.)
- Product images are downloaded **by the extension in the staff member's own browser** from the snapshot page. The server never contacts 1688 (this removes the old "cloud IP blocked" risk).
- **Out of M4: AI.** No AI key, no AI settings, no per-user keys. M2 decides how the AI part works. M4 does not touch the existing AI-key code or settings fields; it only makes sure nothing new depends on them.
- **No translation in M4 (user, 2026-12-14):** product names stay in Chinese in the app, the Excel and the image folder names. The Excel already keeps the Chinese name in column B and a `GOOGLETRANSLATE` formula in the Vietnamese column, so it needs no change. Translation is decided in M2.

## Chosen platform (free first)
| Part | Choice | Why / limit that matters |
| --- | --- | --- |
| Server + built web app | **Render** free web service, one service serves API and the web UI | Vercel dropped (Hobby is non-commercial only, and the web is static so it needs no separate host). Free service **sleeps after 15 min idle, wake-up about 1 min**, 750 free hours/month, local disk wiped on sleep or deploy. |
| Database | **Neon** Postgres free | 1 GB per project, 100 CU-hours/month, sleeps after 5 min idle, writes fail (no charge) if 1 GB is exceeded. Text data for one shop is far below this. |
| Extension | Chrome Web Store, **unlisted** | Fallback: zip + "Load unpacked". Developer registration fee: not yet checked. |
| Accounts | Our own email + password sign-in | Neon has no auth product. |

These limits come from the vendors' pages found on 2026-12-13 and can change: re-read both pricing pages before T7.

**Consequences of the free tier, designed for rather than hidden:**
- The first request after idle waits about a minute. The extension and web UI must show "server is waking up" and retry, not fail. No keep-alive pings (Render says that is not the free tier's purpose).
- No local files: the SQLite file, the server image fetcher and the server zip all go away.
- Everything stateful lives in Neon, including sessions, tokens and the snapshot lock.
- Free tier keeps only a short restore history (Neon Free: 6 hours per current docs). Accepted: no scheduled DB backup in M4 (D13); the exported Excel files are the record.

## Data security on the free platforms

### What data we would host (classification)
| Data | Sensitivity | Where it comes from | Plan |
| --- | --- | --- | --- |
| Password hashes, session ids, extension tokens | **High** (account takeover) | Our own auth | Store only hashes (scrypt for passwords, SHA-256 for random tokens and session ids). Raw values never stored or logged. |
| Contact details inside the raw 1688 order JSON (name, phone, address) | Medium: it is the **forwarding warehouse's** contact (confirmed by the user), business data, not customers' | 1688 order payload, kept as `raw` for re-parse | **Do not store them** anyway (D11). The parsed `Order` model has no such fields, so the Excel does not need them. |
| Orders, prices, supplier, product names and images | Medium (business information, not personal) | Parsed from 1688 | Kept in Neon. Loss is recoverable by re-import. |
| Staff-entered inputs (shipping fee, discounts, notes, edited translations) | Medium | Staff | Kept in Neon; the exported Excel holds a copy, so a DB loss means re-entering them from the last Excel. |
| Who/when on orders (`importedBy`, `updatedBy`, `updatedAt`) and `lastSignInAt` on users | Low (staff personal data) | Our app | Kept. No audit log in M4 (D20). |

Confirmed by the user (2026-12-14): the 1688 delivery contact is the **forwarding warehouse's**, not end customers'. Severity is medium; D11 still removes it (nothing needs it, and it shrinks the stored rows).

### What the vendors actually give us (found 2026-12-13, to be re-verified in T7)
- **Neon:** data encrypted at rest with AES-256 (keys managed by the cloud provider's KMS); SOC 2 Type 1/Type 2 reported, with the full audit reports offered to the Scale plan only; a public SOC 3 summary exists. Customer-managed encryption keys are on Neon's roadmap, **not available**. Free-plan history-restore window: **6 hours** (max 1 GB of history) per the current docs; older changelogs say otherwise, re-check in the console at T7.
- **Render:** TLS 1.2+ for traffic and dashboard; environment variables encrypted at rest; SOC 2 Type 2, with the report restricted to higher-tier workspaces under NDA; workspace audit log records who views or changes env vars. **App logs appear unredacted in the dashboard and API.** Official docs say free instances are **not for production applications**.
- **Neither vendor gives us on free:** compliance reports, an uptime/support commitment, or a backup guarantee. Neon says production use is a reason to move to a paid plan. We did **not** find an explicit ban on commercial use in either free plan; the terms of both must still be read by the user (not done).
- **Region:** both vendors offer Singapore; to be confirmed in T7. The default region may be in the US, so the region is chosen explicitly at creation, closest to the users.

### Risk register
| # | Risk | Likelihood / impact | Mitigation | Residual risk |
| --- | --- | --- | --- | --- |
| R1 | A vendor employee, or a vendor breach, exposes the data | Low / depends on data | Encryption at rest is the vendor's; we cannot add our own keys. **Reduce what is stored (D11)** so a breach exposes business data, not contact details. | Business data (prices, suppliers) readable by the vendor. Accepted. |
| R2 | Our app has a hole (weak sign-in, missing role check, injection) | Medium / high | scrypt, rate limit, HttpOnly + Secure + SameSite cookie, no wildcard CORS, Zod validation on every input, parameterized queries only (Drizzle), role checks tested for every route (T3 done-criteria), `Origin` check on every state-changing request (D15), security headers (CSP, `X-Content-Type-Options`, no framing). | Normal application risk. |
| R3 | Credentials leak (Neon connection string, session secret) | Medium / critical | Secrets only in Render env vars; `guard.mjs` blocks writing connection strings to files; separate DB roles: the app role has no DDL rights, migrations use a different role (T2/T7); long generated DB passwords, rotate if exposed (D17). | The Neon DB is reachable from the internet by whoever holds the connection string (D17). Anyone with access to the Render workspace can read env vars: keep workspace members to the owner only. |
| R4 | Personal data in logs (Render shows logs unredacted) | Medium / medium | Logging rule in `SECURITY.md`: never log bodies, headers, cookies, emails, raw payloads; log ids only. A test sends an ingest and checks the log output. | Low. |
| R5 | Data loss: Neon free keeps 6 h of history, Render disk is wiped | Low-medium / low | No DB backup (D13). Orders are re-imported from 1688; staff inputs are re-entered from the last exported Excel. Neon's 6 h restore covers quick mistakes. | Staff inputs not yet exported are lost. Accepted by the user. |
| R6 | Free tier limits hit (1 GB, CU-hours) or the vendor suspends a free resource | Low / medium | Usage check in `DEPLOY.md`; text data is far below 1 GB; the stored `raw` JSON is the main growth, which D11 also shrinks. Upgrade path documented and costed (D14). | Service stops until upgraded or restored elsewhere. |
| R7 | A staff leaver keeps access (shared 1688 account, sessions, tokens) | Medium / high | Disable user = sessions and extension token die immediately (T3 test); the 1688 password change is a manual step in the runbook. | Depends on the shop following the runbook. |
| R8 | Stolen staff laptop or browser: extension token and 1688 session | Medium / medium | Per-user, revocable extension token; sessions expire (D7); manager can revoke. | Standard. |
| R9 | The extension itself (broad host permissions, supply chain) | Low / high | Narrow `host_permissions` (1688 pages, our server origin, `*.alicdn.com` only); no remote code; token never sent to any other origin; origin-checked pairing message. | Low. |
| R10 | Vendor terms: free plan unsuitable for business use | Unknown | User reads both terms before T7; D14 decides free vs paid. | Open until read. |

### Data minimization (D11), the main mitigation
- `repository.ts` already treats the raw capture as sensitive (comment on delete). Today the raw JSON is stored whole so the parser can be re-run later.
- Change: before the raw order JSON is persisted, remove the contact-detail fields. This lives in `apps/server/src/parsers/1688/` (the only place that knows 1688 formats), as a pure function `redactOrderPayload(raw)`; the ingest service calls it before saving.
- How to find the fields without reading values: inspect only **key names/structure** of the raw capture (allowed by `CLAUDE.md`), list the contact-related keys, and record the key paths in this plan for the user to confirm.
- Approach options: **(a)** remove known contact key paths (simple; a new 1688 field would pass through); **(b)** keep only an allowlist of keys the parser reads (strictest; brittle when the parser grows). Proposal: **(a)** plus a test on the masked fixture that fails if any key whose name looks like name/phone/mobile/address/receiver remains, so a 1688 change is caught.
- A one-off cleanup removes contact fields from already-stored raw rows before any data is copied to Neon.
- Snapshot payloads are product pages with no buyer data; to be confirmed by the same structure check.

## Decisions to confirm (proposed answers)
| # | Question | Proposal |
| --- | --- | --- |
| D1 | Users | Invite-only, up to about 20, one shop. No public sign-up. |
| D2 | Roles | **manager**: create/disable accounts, set global settings (exchange rate, margin), delete orders, release the snapshot lock. **staff**: import, edit, export, download images. |
| D3 | Accounts | The manager creates an account and gets a **one-time invite link** (valid 48 hours, D18) the person uses to set a password. Password reset works the same way. No email service needed in M4. |
| D4 | AI | **Out of M4 (reconfirmed by the user, 2026-12-14).** Discussed and built in M2. M4 neither gates nor extends AI code: from T3 the server **does not expose** the AI routes (`POST /orders/:id/translate`, `POST /settings/test-key`) and `PUT /settings` **does not accept `aiKey`**; `GET /settings` stops returning the AI key hint. The AI code (`ai/`, `translate-service`, the settings AI fields in `packages/core`) stays in the repo, unwired, until M2 decides. T4 hides the AI key and translate parts of the web. |
| D5 | Database | **Move from SQLite (libsql) to Neon Postgres**, Drizzle `pg-core`. Repositories keep their interfaces; business-rule tests stay unchanged. Postgres driver and test database (in-memory PGlite or a Neon dev branch) are chosen at the start of T2. |
| D6 | Local mode | **Dropped.** One mode only (signed-in, hosted). Local development uses the same code with a local Postgres in Docker (two roles like production, see T2 notes). |
| D7 | Sign-in | Email + password, `scrypt` hash (Node `crypto`, no new dependency), session cookie (HttpOnly, Secure, SameSite=Lax), sign-in rate limit, idle and absolute session expiry. Sessions stored in Neon as hashes. |
| D8 | Extension auth | One extension token **per user** (shown once, stored hashed, revocable). |
| D9 | Image folder names | `NN - <product name>`, using the original **Chinese** name (no translation in M4). **Confirmed 2026-12-14.** |
| D10 | Billing | None. Internal use. No card required by the free tiers (as far as the pages state). |
| D11 | Contact details in raw orders | **Do not store them** (redact at ingest, one-off cleanup of old rows). Approach (a) above. **Confirmed 2026-12-14.** |
| D12 | Region | Choose the same region for Render and Neon, closest to the users (Singapore if both offer it); never leave the default. **Confirmed 2026-12-14.** |
| D13 | Backups | **Decided by the user (2026-12-13): no scheduled DB backup in M4.** The exported Excel is the record; the DB is a working store. Rely on Neon's built-in restore window for quick mistakes. Revisit in M2 if approved SEO content becomes data that exists only in the DB. |
| D14 | Free vs paid | Decide after the user reads both vendors' terms. Free is acceptable for the staff pilot (T8) given D11. For **daily real use** the plan costs the minimum paid setup (mainly a Render always-on instance to remove the 1-minute cold start) so the user can compare. **Confirmed 2026-12-14.** |
| D15 | CSRF | Every state-changing request (POST/PUT/PATCH/DELETE) with a session cookie must carry an `Origin` equal to the app origin, else 403. Extension requests use the bearer token, not the cookie. |
| D16 | Sign-in rate limit | Failed-attempt counters live in Neon (not in memory), so a Render restart does not reset them. Limit per email and per IP, with a cool-down. |
| D17 | DB exposure | Neon free is expected to have no IP allowlist (check in T7), so the DB is reachable by anyone with the connection string: long generated passwords for both DB roles, `sslmode=require`, connection string only in Render env, rotation steps in `DEPLOY.md`. |
| D18 | Invite and reset links | Valid **48 hours**, one-time, stored as a hash; a new link cancels the previous one; the manager can revoke. |
| D19 | Deploy safety | `main` protected on GitHub: merge only by PR with CI (typecheck, lint, tests) green. Render deploys from `main` only, and only after CI passes if Render offers that option (check in T7). Rollback steps in `DEPLOY.md`. |
| D20 | Audit log | **Dropped from M4 (user, 2026-12-14).** Who/when on orders (`importedBy`, `updatedBy`, `updatedAt`) and `lastSignInAt` on users cover the pilot. Revisit after T8 if a full history of who did what is needed. |

## Shared-workspace rules (new business logic, TDD)
- **Dedupe by 1688 order id, globally.** Two people importing the same order update one record.
- **Who/when:** every order and edit stores `importedBy`, `updatedBy`, `updatedAt`.
- **No silent overwrite:** saving an order edit sends the version the editor loaded; if someone saved in between, the server rejects it and the UI says so (optimistic concurrency).
- **Snapshot lock:** one shop-wide lock so two people do not run the snapshot loop at once (it uses the shared 1688 session and risks a captcha). The lock has an owner and an expiry so a closed browser does not block everyone; the manager can release it.
- **Approved content is never overwritten** by re-import (existing rule, unchanged).
- **Delete:** manager only.
- **No audit log in M4 (D20).** The who/when fields on orders and `lastSignInAt` on users are the only trail; full history of edits is not kept.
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

## Other risks to settle early
- **Cold start vs extension:** an import sent while Render sleeps may time out. T5 adds wake-up handling and idempotent retry (the ingest is already deduped by order id). Real wake-up times are unmeasured: check them on the first deploy (T7).
- **`SECURITY.md`, `PROJECT-STRUCTURE.md`, `CODING-GUIDELINES.md` conflict with this phase** ("server binds to localhost", "pairing token in `settings`", "SQLite"). T1 updates them deliberately; `guard.mjs` is not bypassed.
- **1688 safety rules do not change:** no auto-login, no calls to 1688 internal APIs, sequential snapshots with delay, stop on captcha. Image fetching from the CDN is a read the user's own browser would do on that page; keep it slow and stop on blocks.

## Order and dependencies
```
T1 ─▶ T2 ─▶ T3 ─▶ T4 ─▶ T5 ─▶ T6 ─▶ T7 ─▶ T8
```

## Tasks

### T1. Security rules and core schemas (TDD)
- Update `SECURITY.md` (hosted, HTTPS only, sessions, per-user hashed tokens, roles, data minimization D11, logging rule, secrets only in Render env, no DB backup by decision D13, vendor limits and the risk register link), and the conflicting lines in `PROJECT-STRUCTURE.md` / `CODING-GUIDELINES.md`. **No AI-key text is added or removed.**
- `guard.mjs`: keep all current rules; add: block writing a Postgres connection string with a password into a file.
- `packages/core`: `User`, `Role`, sign-in request/response, invite, set-password, extension token (created vs info, token only in created), snapshot lock, order version fields and `expectedVersion` on edits, conflict response, image-plan response. **No settings/AI schemas change.**
- **Done:** schemas + tests approved by the user.
- **Status: implemented, waiting for the user's review.** Choices made (proposals, change on request): password minimum 10 characters; `displayName` required; no IP in any schema; `expectedVersion` and order `meta` are **optional** in T1 so existing tests and web keep passing, and become required in T3; errors are one `apiErrorSchema` with a code enum (version conflict is a plain code); the image plan returns `{ orderId, folders: [{ folder, productId, imageUrls }] }`, with folder names `NN - <name>`; snapshot lock is a union on `held`. No audit schemas (D20).

### T2. Data layer: SQLite → Postgres, shared columns, data minimization (TDD)
- **Driver and test DB (decided 2026-12-14):** `pg` (node-postgres) with a small pool for Neon; **PGlite** for tests (`:memory:`, started from a cached migrated dump) and as the zero-config fallback (a folder). **Local development default (2026-12-14): Postgres 16 in Docker** with the same two roles as production (`docker-compose.yml`, `pnpm db:up`), so the `pg` path and role permissions are exercised before deploy. `openDatabase(target)` picks by the string: `postgres://` is Neon and never migrates, anything else is PGlite and migrates on open. One run of the whole suite against a Neon dev branch is part of T7.
- Drizzle `pg-core` schema and migrations; add `users`, `sessions`, `invites`, `extension_tokens`, `snapshot_lock`, `sign_in_attempts` (D16); add `importedBy`, `updatedBy`, `updatedAt`, `version` to orders. Two DB roles: app (DML only) and migration (DDL).
- `redactOrderPayload` in `parsers/1688/` (TDD on the masked fixture), called by ingest before saving; key paths recorded here after a structure-only inspection.
- Repositories keep their interfaces; **existing business tests stay as they are** (never edited to pass). Add contract tests for dedupe, version conflict, lock expiry.
- One-off script to copy the owner's local SQLite orders into Neon, **redacting first**, or skip it and re-import.
- **Done:** whole server suite green on Postgres; the stored raw has no contact keys (test); user approves.
- **Status: implemented, waiting for the user's review (2026-12-14).** Decisions: no copy of old SQLite data (re-import, then delete the local `data/app.db`); `config.test.ts` and the `updateOrderInputs` test were updated with the user's approval; **all timestamp columns are `timestamptz`**, exposed to the code as ISO strings (`isoTimestamp` custom type in `schema.ts`); `updateOrderInputs` itself now returns `ok | not_found | version_conflict` and takes `expectedVersion`; new repositories: `account-repository` (users, sessions, invites, extension tokens), `snapshot-lock-repository`, `sign-in-attempt-repository`. Order `version` goes up on every edit and every re-import. Not in T2: hashing, cookies, middleware, routes (T3).
- **Contact keys removed from the stored raw order (structure-only check of the masked fixture, 2026-12-14; the parser reads none of them). Matched by key name at any depth:** `toFullName`, `toMobile`, `toRealMobile`, `toArea` (recipient: the forwarding warehouse; also under `withModules.logisticInfo`), `buyerLoginId`, `buyerMemberId` (buyer account), `sellerMobile`, `sellerPhone` and `bizExtMap.member.mobile/phone` (supplier phones, not needed). **Snapshot payloads: no redaction**, their `memberModel` keys are booleans or the supplier's member id, no buyer data. Review this list; add a key name to `CONTACT_KEYS` in `redact-order-payload.ts` if the real capture has more.

### T3. Auth and API
- Sign-in/out, session middleware, role checks, invite and reset links, disable user, per-user extension token (ingest uses it), sign-in rate limit stored in the DB (D16), `Origin` check on writes (D15), invite/reset links per D18, CORS limited to the app origin (no wildcard), security headers, request logging that records ids only.
- AI is not exposed (D4): no `translate` and no `test-key` route, `PUT /settings` rejects `aiKey`. Tests of those routes are removed or skipped with the user's approval, and come back in M2.
- Snapshot lock endpoints, concurrency check on edits, image-plan endpoint. Global settings (exchange rate, margin) editable by the manager only.
- **Done:** API tests (no session = 401; staff on manager route = 403; disabled user = 401; stale version = 409; lock held = 409; cookie write with a wrong or missing `Origin` = 403; rate limit still applies after a server restart; used or expired invite link = rejected; log output contains no email/token/payload).
- **Status: implemented, waiting for the user's review (2026-12-14).** Decisions (the user accepted the proposals): session 7 days idle / 30 days absolute; 5 wrong sign-ins per email and 20 per IP in 15 minutes; snapshot lock 10 minutes, renewed by the extension; AI routes not exposed (D4); `create-manager` script for the first account; invite links are `<APP_ORIGIN>/invite#<token>`; new env vars `APP_ORIGIN` and `TRUST_PROXY`. `expectedVersion` and `meta` are now required in `packages/core`. Existing tests were updated with the user's approval (config, app, responses, settings, repository list, workbook). **The web app and the extension cannot sign in yet**: T4 and T5 are needed before they work again, so T3, T4 and T5 should be merged together before any deploy. Open for T4: the autosave of the order form sends the loaded `version`; two saves in flight at once can give a false conflict.

### T4. Web: sign-in, users, pairing
- **Status: DONE, merged to `main` (#12, 2026-12-14).** Choices (user: "follow my suggestions"): pairing shows the token once and posts `{type:"cucbong:pair", token, serverUrl}` to its own origin for T5; no self-service password change (a manager issues a new link); on a 409 the page shows a banner with "Tải lại" (typing in progress is lost); only pure logic is unit-tested (no jsdom); "server starting" banner after 4 s, GET retries 3 times (502/503/504 or network); the snapshot-lock card is in Settings (manager). Autosave goes through `orders/save-queue.ts`, which fixes the false-conflict risk noted in T3. Checked by hand in Chrome against a temp local server (invite, set password, sign in, users page, create user, settings, sign out).
- Sign-in page, sign-out in the sidebar, manager's users page (create, invite link, disable, reset), "Ghép nối tiện ích" button, "who/when" shown on orders, conflict message, "server is waking up" state. Vietnamese labels.
- Global settings visible and editable by the manager only; staff see them read-only. The AI key field and its test button are hidden (D4).
- **Done:** user runs the flow on a dev database.

### T5. Extension: pairing, wake-up handling, image download
- **Status: implemented, user confirmed testing on a real order (2026-12-14).** The user accepted all four recommendations (D-T5-1 `fflate`, D-T5-2 zip built in the worker and passed as a data link, D-T5-3 `GET /api/image-plan?entryId=&scope=`, D-T5-4 no localhost in a production build). What was built: image plan by entry (server, tested); `pairMessageSchema`/`pairAckSchema` in `packages/core`; the web waits for the extension's ack (2 s, then shows the manual way); `VITE_SERVER_URL` decides the manifest host permission and the pairing page, and a production build without it fails (localhost is allowed only with an explicit value or in the dev build, which is how local testing works); retry 3 x 20 s with the popup saying "waking up"; the loop takes the shop lock before starting, renews it while running and gives it back when it ends; image buttons on the snapshot page, zip via `chrome.downloads`. **Fallbacks if issues arise in wider testing:** (1) whether the image CDN accepts a request from the worker without a 1688 referer; if not, the fetch moves into the snapshot page's content script (only `image-downloader.ts` changes); (2) whether `chrome.downloads` accepts a data link of several MB; if not, switch to an offscreen document. Open point kept simple on purpose: while a captcha is waiting, the lock is not renewed and frees itself after 10 minutes.
- (Original plan below, kept for the record.) T3 and T4 are merged, so the extension was the only part that still could not sign in (it sent no per-user token).
- **Facts from the code (checked 2026-12-14):** the server already has `GET /orders/:id/image-plan[?product=]` (session or token), `GET/POST/DELETE /snapshot-lock` (token allowed, 409 `lock_held`, TTL 10 min) and `POST /api/ingest` with the token. The web posts `{type:"cucbong:pair", token, serverUrl}` to its own origin (`SettingsPage.tsx`). The extension today: `server-settings.ts` (default `http://localhost:5688` + pasted token), `server-client.ts` (`request()` has no timeout or retry), `unsent-queue.ts`, the loop in `SnapshotRunner`, host permissions 1688 + localhost only.
- **Gap found:** a snapshot page URL has only `order_entry_id`, but the image plan is keyed by order id. Proposal (small server change, TDD): `GET /api/image-plan?entryId=&scope=product|order` finds the order and product that own that entry and returns the same plan. The extension then needs no order data (stays thin).

**Steps, in this order** (each ends with typecheck + lint; extension code is not TDD, but pure helpers and the server endpoint are):
1. **Config and pairing.** `VITE_SERVER_URL` read in one place (`lib/server/server-settings.ts`) and used as the default; the manual URL/token form stays in the popup as fallback. A new content script, matching only the app origin, listens for `cucbong:pair`, checks `event.source === window` and `event.origin === location.origin`, validates the payload with a Zod schema from `packages/core`, saves `{serverUrl, token}` and answers with an ack. The web waits for the ack and shows "Đã ghép nối" (small change in `SettingsPage.tsx`). Manifest host permissions: 1688 + the app origin.
2. **Wake-up aware requests.** One `request()` with a timeout (about 20 s a try, tunables in a config file), up to 3 tries with backoff on network error or 502/503/504, and a popup state "Máy chủ đang khởi động…". Retry is safe: ingest is deduped by order id. A 401 (token revoked or user disabled) stops the loop and shows "Hãy ghép nối lại từ trang web". The unsent queue keeps working.
3. **Lock-aware snapshot loop.** Before `snapshot-start`: `POST /snapshot-lock`; on 409 show the owner's name and do not start. Renew after each product; release on finish, stop and captcha stop. A closed browser frees itself after 10 minutes (server TTL); the manager's force release already exists.
4. **Image plan by entry (server, TDD).** The endpoint from "Gap found". Tests: unknown entry = 404; product scope returns one folder, still numbered by its place in the order; order scope returns all; no session or token = 401.
5. **Image download.** A content script on the snapshot page adds two buttons ("Tải ảnh sản phẩm này", "Tải ảnh cả đơn"). The worker gets the plan, downloads the URLs one at a time with a short jittered delay (same rule as snapshots), stops on 403 or a captcha-like response, zips, and saves with `chrome.downloads`. Layout `1688_<orderId>_images.zip` → `NN - <name>/0.jpg, 1.jpg …`. Failed images are listed to the user, not dropped. Progress and the failed list show in the popup.
6. **Manifest and docs.** Add the `downloads` permission and the image CDN host permission (take the real hosts from the plan of a real order; expected `*.alicdn.com`), write the Web Store justification, update `SECURITY.md` (extension may reach: 1688, the app origin, the image CDN) and the comment in `wxt.config.ts`.

**Decisions needed from the user (recommendation first):**
- **D-T5-1 zip library:** `fflate` (small, no dependencies, works in a service worker). It is a new dependency, so I ask first. Alternative: no zip, one `chrome.downloads` file per image into a folder (no library, but many files and Chrome may ask to allow multiple downloads).
- **D-T5-2 where the zip is built:** MV3 service workers have no `URL.createObjectURL`. Recommended: build in the worker and pass a data URL to `chrome.downloads`, one zip per click (large orders: one zip per product). Alternative: an offscreen document (adds the `offscreen` permission).
- **D-T5-3 entry lookup:** the `?entryId=` endpoint (recommended) vs the extension remembering `entryId → orderId/productId` from the ingest response (no server change, but breaks if extension storage is cleared).
- **D-T5-4 localhost:** keep `http://localhost/*` only in the dev build, not in the Web Store build (recommended; needs a second build mode).

**Risks:** the image CDN may refuse a request that has no 1688 referer. A `fetch` from the worker does not carry the page's referer, so the download may have to run in the snapshot page's content script instead: **test this on one real order first, before building step 5.** A cold start in the middle of a long image run (each request retries on its own). The 1688 safety rules stay: sequential, delay, stop on a block, no automatic login.

- **Done:** one-click pairing from the web; a snapshot run is refused while someone else holds the lock, with their name shown; images arrive in numbered product folders in one zip on a real order; a revoked token shows the re-pair message.

### T6. Remove the server-side image code
- Delete `image-fetcher.ts`, `zip.ts`, the `images.zip` route and the web button that used it; keep `planImageFolders` tests.
- **Ready for review (2026-12-14).** Removed server downloads, ZIP creation and both web download buttons. The snapshot links and both image plan APIs remain. Unknown API GET requests return 404 even when serving the SPA.
- **Checks:** Both new regression tests failed before removal. After removal, typecheck and all 390 tests across 50 files passed, including folder planning. Lint passed after configuring Node/CommonJS for Codex hooks only.
- **Follow-up (2026-12-14):** The 1688 order detail panel and toolbar popup now offer whole-order downloads via the existing order ID endpoint. Product snapshots offer both scopes in both places. The worker serializes starts. No new permissions.
- **Verification:** 399 tests passed, including 9 new page/action tests. Typecheck and lint passed. After refining popup URL detection, reran the 24 extension tests, extension typecheck and lint. Localhost build, manifest and simulated button/progress checks passed.
- **Manual check (2026-12-14):** The user confirmed the order panel and toolbar download actions work. Next: review and merge T6 with the extension changes before T7.

### T7. Deploy and vendor checks
- `render.yaml` (or documented manual setup): build, start command, health check path; region per D12; secrets only in Render env vars; Neon connection string with `sslmode=require`; Render workspace limited to the owner.
- D17: generated DB passwords, check whether Neon free offers an IP allowlist. D19: GitHub branch protection on `main`, Render deploy only from `main` after CI (if offered).
- Runbook `docs/engineering/DEPLOY.md` (update, rollback, add or remove a user, rotate secrets, what to do when limits are hit or a leak is suspected, how to use Neon's restore window, and that the DB is not backed up per D13).
- Measure the real Render wake-up and Neon first-query times and tune extension timeouts.
- **User reads and confirms** Render and Neon terms for business use, and the current free-plan restore window; re-read pricing; produce the D14 cost comparison; Chrome Web Store unlisted submission.
- **Done:** the hosted URL works from a clean machine; the D14 decision is recorded.

**T7 progress (2026-12-15):**
- Merged: `render.yaml` and `docs/engineering/DEPLOY.md` (#18); fix so the Render build skips the extension install, which needs `VITE_SERVER_URL` (#19). CI added in #17.
- Deployed by the user: Neon project (Singapore, Free, roles `cucbong_migrate` and `cucbong_app`, database `cucbong`; passwords kept only by the user) and the Render web service from the Blueprint (`DATABASE_URL`, `APP_ORIGIN` entered by the user). Migrations applied manually with the migration role. The user considers the deploy done.
- Neon findings (now in DEPLOY.md): Free plan has no IP allowlist (D17 relies on long passwords), restore window is 6 h, role and database steps work as written.
- Decisions: migrations run by hand from the owner's machine (no Render pre-deploy on free, app role has no DDL); first manager via `create-manager`; extension built on a developer machine with `VITE_SERVER_URL` (https required except localhost).
- Known extension behaviour: the saved `serverUrl` (from pairing) overrides the build URL, so a rebuilt extension keeps an old address until the user re-pairs or edits the server field. Possible UX fix: warn or reset when they differ (not done).
- Render page was flagged "deceptive" by the browser (new `onrender.com` subdomain with a login form). Remedy: Safe Browsing report, custom domain long term.
- Chrome Web Store: the listing needs a $5 developer fee, a zip from `wxt zip`, English description, permission reasons (`storage`, `alarms`, `downloads`, host permissions), 1280x800 screenshots, privacy policy URL. The dev console cannot be scripted by Claude in Chrome; the user fills it by hand. Screenshots must mask personal data (name, phone, address).
- Still open: confirm the first manager was created and the real URL works from a clean machine; measure Render wake-up and Neon first-query times (DEPLOY.md table) and tune extension timeouts; verify `checksPass` on push and real `X-Forwarded-For`; GitHub branch protection on `main` (D19); user reads Render and Neon terms (R10) and D14 decision; bump extension version to 0.1.0 and publish privacy policy page.
- **Manual acceptance (2026-12-15):** the user confirmed T7 is accepted. The extension was submitted to the Chrome Web Store (unlisted) and is waiting for Google's review. Items above not yet recorded as done (wake-up measurements, branch protection, vendor terms and D14, `checksPass` and `X-Forwarded-For` checks) stay as follow-ups to settle during T8.
- Next: when the review passes, give the store link to the staff and start T8 (acceptance with real staff).

### T8. Acceptance with real staff
- 2-3 staff: sign in, pair, import, snapshots, Excel (Chinese product names), image download per product and whole order, edit conflict, lock, sign-out, disabled-account check.
- Security checks: no contact keys in stored rows, logs clean after the run, a staff account cannot reach manager routes, a disabled account is cut off at once.
- Fix issues, mark M4 done. **Done:** the user accepts.
- **Status: DONE (2026-12-15).** The user reported that T8 is complete and M4 is closed. Details of the staff run were not recorded here. The T7 follow-ups (wake-up measurements, branch protection on `main`, vendor terms and D14, `checksPass`, `X-Forwarded-For`) stay listed in the T7 notes; settle them in a later chore, not as M4 blockers.

## Out of M4
Audit log (D20, revisit after T8), AI key, AI settings and SEO generation (M2, on the same shared model), public sign-up, billing, email delivery, SSO, Shopee bulk-upload template (Phase 2).
