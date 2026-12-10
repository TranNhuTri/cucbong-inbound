# Implementation plan

Follows the roadmap in `PRD.md`. Each phase ends with a concrete, checkable result.

## P0: Extension spike
**Goal:** know the real 1688 data before designing anything on top of it. Progress and per-task state: `P0-SPIKE.md`; findings: `P0-FINDINGS.md`.
- [x] WXT extension (MV3) on the order detail page; capture the order JSON the page already requests (T1, T2 done).
- [ ] Save raw samples to `apps/server/test/fixtures/raw/` (gitignored); make masked copies in `fixtures/`.
- [x] Check what the JSON lacks: snapshot link is built from the entry ID; snapshot page is client-rendered (needs a real tab). Description is not fetched.
- [x] Snapshot loop built and tested in Chrome (T4). Shipped order with tracking number captured.
- [ ] Settle the open points in `PROJECT-STRUCTURE.md` §8.

**Done when:** masked fixtures committed, and we know which fields come from JSON vs snapshot.

## M1: Order to Excel
**Scope:** E1, E2, E3, US-5.1, US-6.1.
1. `packages/core`: Zod schemas (ingest payload, order model).
2. Server: Hono, SQLite + Drizzle, ingest endpoint with pairing token, bound to localhost.
3. `parsers/1688/`: raw to order model, tested against the fixtures. Dedupe on re-import.
4. Extension: send raw data to the server (still no parsing).
5. Excel (ExcelJS): sheets 1, 2, 4 from real data.
6. Web (React + Vite): order list, order detail, download Excel. Served by the server on one port.

**Done when:** a real order becomes an Excel file with sheets 1, 2, 4.

## M2: SEO content
**Scope:** E4 and sheet 3.
1. AI settings (key stored in `settings` table, masked in UI).
2. Vercel AI SDK: generate Vietnamese title/description per product. Draft and tune the SEO prompts here on real fixtures (moved from P0).
3. Review UI: edit, approve, regenerate. Approved content is never overwritten.
4. Sheet 3 in Excel.

**Done when:** a 50-product order has all content approved and exported.

## M3: Polish
- Remaining Should stories.
- Use on 2-3 real orders, fix bugs.

## Phase 2 (later)
Deploy to a free platform; export Shopee bulk-upload template.

## Ground rules
- Thin extension, only `parsers/1688/` knows 1688 formats, types only in `core`.
- Follow `SECURITY.md`; Claude never touches 1688.com, so the user captures samples by hand.
- One phase at a time, commit per working step.
