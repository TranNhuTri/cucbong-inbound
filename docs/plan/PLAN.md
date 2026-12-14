# Implementation plan

Follows the roadmap in `PRD.md`. Each phase ends with a concrete, checkable result.

## P0: Extension spike
**Goal:** know the real 1688 data before designing anything on top of it. Progress and per-task state: `P0-SPIKE.md`; findings: `P0-FINDINGS.md`.
- [x] WXT extension (MV3) on the order detail page; capture the order JSON the page already requests (T1, T2 done).
- [x] Save raw samples to `apps/server/test/fixtures/raw/` (gitignored); make masked copies in `fixtures/` (T5 done).
- [x] Check what the JSON lacks: snapshot link is built from the entry ID; snapshot page is client-rendered (needs a real tab). Description is not fetched.
- [x] Snapshot loop built and tested in Chrome (T4). Shipped order with tracking number captured.
- [x] Settle the open points in `PROJECT-STRUCTURE.md` §8 (the rest are tracked as M1 tasks).

**Done (approved by the user, Dec 11, 2026).**

## M1: Order to Excel
**Scope:** E1, E2, E3, US-5.1, US-6.1. Task detail and state: `M1-ORDER-TO-EXCEL.md` (T1–T12).
1. Tooling (Vitest, typecheck), then `packages/core`: Zod schemas (ingest payload, order model).
2. `parsers/1688/`: raw to order model and snapshot to product, TDD against the fixtures.
3. Server: Hono, SQLite + Drizzle, ingest endpoint with pairing token, bound to localhost. Dedupe on re-import.
4. Extension: send raw data to the server (still no parsing); "Get this order" starts the snapshot loop.
5. Cost calculation, translation (E2) and AI key settings (US-6.1).
6. Excel (ExcelJS): sheets 1, 2, 4 from real data.
7. Web (React + Vite): order list, order detail, settings, download Excel. Served by the server on one port.
8. Acceptance on 1–2 more real orders.

**State (Dec 11, 2026): M1 is done.** T1–T12 finished; the user ran the flow on real orders (Chrome, AI key, Excel) and accepted it. Next: M4 (multi-user and deploy), then M2.

**Done when:** a real order becomes an Excel file with sheets 1, 2, 4.

## M4: Shared shop workspace and deploy (IN PROGRESS: T1-T4 done, T5 planned) — runs NEXT, before M2
**Order:** the user wants Excel export released to the shop's staff before any AI feature, so M4 comes before M2 (IDs are kept). AI is out of M4 (no AI key or AI settings work, no translation: product names stay Chinese); M2 decides how the AI part works. SEO generation (M2) is not part of the release.
**Scope:** invite-only accounts (manager/staff), one shared order list for the shop, per-user extension token, snapshot lock, image download by the extension into per-product folders, SQLite to Neon Postgres, deploy on Render (server + web) + Neon (DB), both free tiers. Task detail: `M4-MULTI-USER-DEPLOY.md` (T1-T8).
1. Security rules and core schemas; data layer to Postgres with shared-workspace rules (TDD).
2. Sign-in, invite links, per-user extension token, web users page, one-click pairing.
3. Extension image download (snapshot page, folders named by product, order preserved); remove server image code.
4. Render + Neon deploy (measure wake-up times there), acceptance with 2-3 staff. No DB backup (D13) and no audit log (D20) in M4.

**Done when:** invited staff share one order list on the hosted app, export Excel and download images per product.

## M2: SEO content (after M4)
**Depends on M4:** runs on the hosted Postgres database and the shared shop workspace (no per-user data); new tables record who approved and when.
**Scope:** E4 and sheet 3. Task detail and state: `M2-SEO-CONTENT.md` (T1–T8).
1. AI settings (key stored in `settings` table, masked in UI).
2. Vercel AI SDK: generate Vietnamese title/description per product. Draft and tune the SEO prompts here on real fixtures (moved from P0).
3. Review UI: edit, approve, regenerate. Approved content is never overwritten.
4. Sheet 3 in Excel.

**Done when:** a 50-product order has all content approved and exported.

## M3: Polish
- Remaining Should stories.
- Use on 2-3 real orders, fix bugs.

## Phase 2 (later)
Export Shopee bulk-upload template. (Deploy moved to M4.)

## Ground rules
- Thin extension, only `parsers/1688/` knows 1688 formats, types only in `core`.
- Follow `SECURITY.md`; Claude never touches 1688.com, so the user captures samples by hand.
- One phase at a time, commit per working step.
