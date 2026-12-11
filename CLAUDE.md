# CLAUDE.md

Cục Bông Inbound: local tool that pulls paid 1688 orders via a Chrome extension, translates to Vietnamese, generates Shopee SEO content with AI, and exports a 4-sheet Excel. Single user.

**Status (Dec 11, 2026):** phase **P0 extension spike**, branch `spike/capture-1688-order-json`. Done: monorepo scaffold, security hook, WXT extension (T1), network capture (T2: MAIN-world hook + allowlist filter + popup that downloads JSON) and the snapshot loop (T4: background worker, random delay, captcha pause; tested in Chrome). `apps/server`, `apps/web`, `packages/core` are still empty stubs. Fixtures done (T5: `order-1.json`, `snapshot-1.json`, mocked by `scripts/mask-fixture.mjs`) and findings finalized (T7, waiting for user review). P0 approved by the user (Dec 11, 2026). Next: M1 (server + parser + Excel); task plan and state in `docs/plan/M1-ORDER-TO-EXCEL.md`. SEO prompt trial (T6) is dropped from P0; prompts are tuned in M2. P0 task state: `docs/plan/P0-SPIKE.md`.

**What P0 found (details in `docs/plan/P0-FINDINGS.md`):**
- Data comes from signed mtop APIs, captured by wrapping `fetch`/XHR; we never call them ourselves.
- Order API exists twice: Chinese original (`com.alibaba.shared.trade.service.mtoporderservice.queryorder`, the only one captured) and 1688's Vietnamese machine translation (same structure, ignored). Tracking number is `model.logistics.billNo`, so the parcel-list API is not captured.
- The snapshot link is **built** from `orderEntries[].id` (`trade.1688.com/order/offer_snapshot.htm?order_entry_id=...`), not an API field. The page is client-rendered, so the server cannot fetch it; the extension opens real tabs sequentially and the hook captures `mtopordersnapshotservice.view`.
- Product description is **not** fetched (decision); the AI writes it from specs/attributes. US-4.6 dropped.

**Working rules for this phase:**
- Raw captures live in gitignored `apps/server/test/fixtures/raw/` (contain name/phone/address). Never read or print values; only inspect field names/structure when analyzing, and only the user commits the mock copies.
- Hook `.claude/hooks/guard.mjs` runs via `$CLAUDE_PROJECT_DIR`; if it seems inactive, reload hooks (`/hooks`).
- Task details live in `docs/plan/P0-SPIKE.md`; each task opens with a short **Summary** (known / decided / open). Read that section only, not the whole file. Record decisions there as soon as they are made.
- Snapshot loop runs in the background service worker (queue in `chrome.storage`); content script only reports per-entry results.
- Commit and push need user approval; commit messages end with the Co-Authored-By line.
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
- Approved SEO content is never overwritten by re-import or regenerate.
- Code identifiers in English, UI labels in Vietnamese.

## Testing

- TDD for the 1688 parser, Zod schemas, and business logic (see `docs/engineering/TESTING.md`). Not for the P0 spike or UI.
- Never edit a test to make it pass. If a test looks wrong, ask the user.
- Fixtures are generated from real captures by `scripts/mask-fixture.mjs`: real structure and value formats, every value mocked. Never hand-write 1688 payloads.
