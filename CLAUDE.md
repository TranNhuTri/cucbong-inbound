# CLAUDE.md

Cục Bông Inbound: local tool that pulls paid 1688 orders via a Chrome extension, translates to Vietnamese, generates Shopee SEO content with AI, and exports a single-sheet Excel (order key/value rows, then items). Single user.

**Status (Dec 21, 2026):** phase **M1 (order to Excel) and M4 (shared shop workspace + deploy on Render/Neon) are done.** The hosted app is in use; the extension is submitted to the Chrome Web Store (unlisted), waiting for Google's review. Open follow-ups from T7: wake-up measurements, branch protection on `main`, vendor terms/D14. **Next is M2 (SEO content), now planned as an MCP server the staff's AI client uses to save SEO drafts; no AI key in the service** (plan and decisions to confirm in `docs/plan/M2-SEO-CONTENT.md`; M4 notes in `docs/plan/M4-MULTI-USER-DEPLOY.md`). **M2/T0 (MCP transport and Bearer spike on Render) is done (Dec 16, 2026); its Summary in the M2 plan waits for the user's approval. O1 is closed (Pro plan, no author tracking). M2 is an MVP of two fields (SEO name and description; limits 120 and 3,000; no category, status, keywords or variant names). T1 (core schemas), T2 (database) and T3 (guidelines, checks and shop info block) are merged. T4 (SEO service) is merged. T5 (MCP server, token and tools) is merged; its manual run from the Claude apps is pending. T6 (web: token page and SEO edit UI) is merged; its browser check is pending. T7 (Excel: SEO name and description columns in the "Raw" sheet) is done (PR #32). T8 (real-order acceptance and prompt tuning, guide in `docs/plan/M2-T8-GUIDE.md`) was run by the user on Dec 21, 2026 with a "quite good" result; timings, keyword comparison and Seller Center checks are not recorded yet, and the user has not yet confirmed final M2 acceptance. Next is that confirmation, then marking M2 done.** The M1 notes below describe the original local build. P0 (extension spike) is done and approved; findings in `docs/plan/P0-FINDINGS.md`. M1/T1 tooling is done; T2 (core schemas), T3 (order parser) and T4 (snapshot parser + product merge), both in `apps/server/src/parsers/1688/`, are done. T5–T11 (database, Hono API, extension→server, cost, translation, Excel, web) are built, and T12 (real-order acceptance) was accepted by the user's manual run. Task plan and state: `docs/plan/M1-ORDER-TO-EXCEL.md`. Extension (capture + snapshot loop) works and is tested in Chrome; `apps/server` (Hono + Postgres) and `apps/web` (React) are implemented. Fixtures: masked `order-1.json` and `snapshot-1.json` in `apps/server/test/fixtures/1688/`.

**What P0 found (details in `docs/plan/P0-FINDINGS.md`):**
- Data comes from signed mtop APIs, captured by wrapping `fetch`/XHR; we never call them ourselves.
- Order API exists twice: Chinese original (`com.alibaba.shared.trade.service.mtoporderservice.queryorder`, the only one captured) and 1688's Vietnamese machine translation (same structure, ignored). Tracking number is `model.logistics.billNo`, so the parcel-list API is not captured.
- The snapshot link is **built** from `orderEntries[].id` (`trade.1688.com/order/offer_snapshot.htm?order_entry_id=...`), not an API field. The page is client-rendered, so the server cannot fetch it; the extension opens real tabs sequentially and the hook captures `mtopordersnapshotservice.view`.
- Product description is **not** fetched (decision); the AI writes it from specs/attributes. US-4.6 dropped.

## Handoff between Claude Code and Codex

Use the status above to locate the active milestone in `docs/plan/`. Read
the relevant task and its decisions before resuming. Check the working tree
for unfinished changes. Historical phase notes apply only to that phase.

When work changes the project state, update the milestone task with decisions,
tests run and results, open issues, pending manual checks and the next step.
Refresh the status above when the milestone or next action changes. Keep
manual acceptance pending until the user confirms it. Both tools use these
records across sessions. Keep credentials, personal data and chat transcripts out.

**Working rules for this phase:**
- Raw captures live in gitignored `apps/server/test/fixtures/raw/` (masked copies are in `fixtures/1688/`) (contain name/phone/address). Never read or print values; only inspect field names/structure when analyzing, and only the user commits the mock copies.
- Hook `.claude/hooks/guard.mjs` runs via `$CLAUDE_PROJECT_DIR`; if it seems inactive, reload hooks (`/hooks`).
- For the completed P0 spike, read only the relevant task's **Summary** in `docs/plan/P0-SPIKE.md`.
- Local DB is Postgres in Docker: `pnpm db:up` (needs `.env` files, see README "Local database"); `pnpm db:reset` deletes all local data, only the user runs it. Tests still use in-memory PGlite.
- Snapshot loop runs in the background service worker (queue in `chrome.storage`); content script only reports per-entry results.
- Commit and push need user approval; commit messages end with the Co-Authored-By line.
- Pull request title and description are in English, following `docs/engineering/PR-TEMPLATE.md`.
- **New branch = always from up-to-date `main`:** `git checkout main && git pull --ff-only origin main`, then `git checkout -b <type>/<name>`. Never branch from another feature branch. Enforced by `.claude/hooks/branch-guard.mjs`; details in `docs/engineering/GIT-WORKFLOW.md`. If the hook blocks you, follow its message; do not bypass it.

Read before implementing:
- `docs/product/PRD.md`: what to build (user stories, Excel structure, AI rules)
- `docs/engineering/PROJECT-STRUCTURE.md`: stack, monorepo layout, conventions
- `docs/engineering/SECURITY.md`: secrets, personal data, 1688 safety (enforced by `.claude/hooks/guard.mjs`)
- `docs/engineering/TESTING.md`: what gets TDD, fixtures, test workflow
- `docs/engineering/CODING-GUIDELINES.md`: how to write code here (layering, design patterns, cleanup checklist). Follow it for every change.

## Key rules

- Extension is thin: sends raw order JSON / snapshot JSON to the server, never parses (only an allowlist + success check on captured responses).
- Only `apps/server/src/parsers/1688/` knows 1688 formats.
- All types and API schemas live in `packages/core` (Zod); apps import only from it.
- Never store the 1688 password, auto-login, call 1688 internal APIs, or auto-order/pay. Snapshots: sequential with delay, stop on captcha.
- Existing SEO content (name, description) is never overwritten by re-import, and by the AI only when it passes `overwrite: true` (MVP has no approval status).
- Code identifiers in English, UI labels in Vietnamese.

## Testing

- TDD for the 1688 parser, Zod schemas, and business logic (see `docs/engineering/TESTING.md`). Not for the P0 spike or UI.
- Never edit a test to make it pass. If a test looks wrong, ask the user.
- Fixtures are generated from real captures by `scripts/mask-fixture.mjs`: real structure and value formats, every value mocked. Never hand-write 1688 payloads.
