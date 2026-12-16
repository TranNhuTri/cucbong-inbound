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

**State (Dec 15, 2026): M1 and M4 are done.** The hosted app (Render + Neon) is in use by the shop's staff; the extension is submitted to the Chrome Web Store (unlisted). Next: M2, now planned as an MCP server (below). M2/T0 (MCP spike) is done on Dec 16, 2026; its Summary waits for the user's approval. O1 is closed (Pro plan, drafts do not track the author). M2 is an MVP of two fields (SEO name, description). T1 (core schemas) is done and in PR for review; next is T2 (database).

**Done when:** a real order becomes an Excel file with sheets 1, 2, 4.

## M4: Shared shop workspace and deploy (DONE 2026-12-15)
**Order:** the user wants Excel export released to the shop's staff before any AI feature, so M4 comes before M2 (IDs are kept). AI is out of M4 (no AI key or AI settings work, no translation: product names stay Chinese); M2 decides how the AI part works. SEO generation (M2) is not part of the release.
**Scope:** invite-only accounts (manager/staff), one shared order list for the shop, per-user extension token, snapshot lock, image download by the extension into per-product folders, SQLite to Neon Postgres, deploy on Render (server + web) + Neon (DB), both free tiers. Task detail: `M4-MULTI-USER-DEPLOY.md` (T1-T8).
1. Security rules and core schemas; data layer to Postgres with shared-workspace rules (TDD).
2. Sign-in, invite links, per-user extension token, web users page, one-click pairing.
3. Extension image download (snapshot page, folders named by product, order preserved); remove server image code.
4. Render + Neon deploy (measure wake-up times there), acceptance with 2-3 staff. No DB backup (D13) and no audit log (D20) in M4.

**Done when:** invited staff share one order list on the hosted app, export Excel and download images per product.

## M2: SEO content through an MCP server (NEXT, planned 2026-12-15)
**Change of approach:** the service no longer calls an AI API itself. It exposes an MCP server; staff use their own AI client (Claude Desktop, Claude Code, or a connector) to read the products that need content, write the Vietnamese SEO text and save the SEO name and description. A human reads and edits them in the web app. No AI key and no AI cost in the service. Translation of order info is out of M2 (product names stay Chinese, as in M4).
**Depends on M4:** hosted Postgres, per-user accounts and hashed tokens.
**Scope:** E4 and sheet 3. Task detail, decisions and risks: `M2-SEO-CONTENT.md` (T0-T8).
1. Core schemas and `product_seo` table; prompt rules and automatic checks as pure code (TDD).
2. MCP server on the same Hono app (`/mcp`, per-user revocable MCP token, least-privilege tools: read products, read guidelines, save SEO content; no delete).
3. Web: MCP token page and setup instructions, SEO name and description edit UI, sheet 3 in Excel.
4. Real-order acceptance and prompt tuning.

**Done when:** a 50-product order has an SEO name and description for every product, exported in sheet 3. MVP: no category, approval status, keywords or variant names (can be added later).

## M3: Polish
- Remaining Should stories.
- Use on 2-3 real orders, fix bugs.

## Phase 2 (later)
Export Shopee bulk-upload template. (Deploy moved to M4.)

## Ground rules
- Thin extension, only `parsers/1688/` knows 1688 formats, types only in `core`.
- Follow `SECURITY.md`; Claude never touches 1688.com, so the user captures samples by hand.
- One phase at a time, commit per working step.
