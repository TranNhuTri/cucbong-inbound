# M1 detail: Order to Excel

Parent: `PLAN.md`. Scope: E1 (US-1.1, 1.3, 1.4; 1.2 fallback input is Should, later), E2 (US-2.1, 2.2), E3 (US-3.1–3.3), US-5.1, US-6.1.
**Done when:** a real order captured in Chrome becomes an `.xlsx` with sheets 1, 2, 4 (Excel formulas recalculate when the yellow cells are filled).
Out of M1: SEO content and sheet 3 (M2), glossary US-2.3, suggested price US-3.4 as a setting UI, multi-order export US-5.2, offline resend US-6.3 (the extension only shows "not connected"), fallback input US-1.2.

## Status
| Task | State |
| --- | --- |
| T1 Tooling | **Done** (Dec 11, 2026) |
| Cleanup (folder structure) | **Done** (Dec 11, 2026), see "Cleanup" below |
| T2 Core schemas | **Done** (Dec 11, 2026): 6 schema files, 41 tests green with T1's 3, typecheck clean |
| T3 Order parser | **Done** (Dec 11, 2026): 25 tests green on `order-1.json` (68 in the repo), typecheck clean |
| T4 Snapshot parser | **Done** (Dec 11, 2026): 26 tests green (95 in the repo), typecheck clean |
| T5 Database | **Done** (Dec 11, 2026): 12 repository tests on an in-memory DB |
| T6 Server API | **Done** (Dec 11, 2026): route tests with Hono's test client |
| T7 Extension to server | **Done** (Dec 11, 2026): typecheck and build pass; tried in Chrome by the user |
| T8 Cost calculation | **Done** (Dec 11, 2026): 7 tests, in `packages/core/src/cost/` |
| T9 Translation + AI settings | **Done** (Dec 11, 2026): tests use a fake translator; tried with a real key by the user |
| T10 Excel builder | **Done** (Dec 11, 2026): 7 workbook tests + export route test; opened in Excel by the user |
| T11 Web app | **Done** (Dec 11, 2026): typecheck and build pass, served by the server on one port; tried in a browser by the user |
| T12 Real-order acceptance | **Done** (Dec 11, 2026): the user ran the whole flow on real orders and accepted it. Extra fixtures for other order shapes (multi-parcel) were not added; the parser still reports unreadable fields instead of failing |

## Who does what
| Step | Owner |
| --- | --- |
| Propose tests, write code, typecheck | Claude |
| Approve tests and the `*.expected.json` files (TDD gate, `TESTING.md`) | User |
| Capture real orders in Chrome, test extension ↔ server, pick AI provider and key | User |
| Mock extra fixtures when a new shape appears (`scripts/mask-fixture.mjs`) | User runs, Claude checks the mock |

Claude never opens 1688.com or reads `fixtures/raw/`. Commit and push need user approval.

## Order and dependencies
```
T1 ─▶ T2 ─▶ T3 ─┬▶ T5 ─▶ T6 ─▶ T7 ─┐
          └▶ T4 ─┘   │              ├▶ T12
                     ├▶ T8 ─▶ T10 ─▶ T11
                     └▶ T9 ─────────┘
```
Vertical slice first: T1–T7 give "click in Chrome → order stored on server". Then T8–T11 give "stored order → Excel".

## Tasks

### T1. Tooling
**Summary:** `core`, `server`, `web` are empty stubs; no test runner, no shared tsconfig.
- Vitest at the root (`pnpm test` already runs `pnpm -r --if-present test`); decide where shared test helpers live (`TESTING.md` open items). Add a `typecheck` script per package and a base `tsconfig` with `strict`.
- `packages/core` consumed as TypeScript source by workspace packages (no build step unless the extension needs it).
- Server runs with `tsx` in dev; `.env` for port (default `5688`) and DB path; `data/` is gitignored already.
- **Done:** `pnpm test` and `pnpm -r --if-present typecheck` run green on an empty test.

### T2. Core schemas (TDD)
**Summary:** types live only in `packages/core`, derived with `z.infer`.
- Naming (approved with the tests): clear common words, unit in the name. Money fields end in `Fen` (integer CNY fen, convert at the edge); quantity is a whole number; dates are ISO strings; `productId` (not `sourceId`), `lineId`, `type`, `rawData`, `pageUrl`, `receivedAt`.
- `models/`: `money.ts` (`moneySchema`), `order.ts` (`Order`: `orderId`, `paidAt`, optional `trackingNumber`, `shippingFeeFen`, `discountFen`, `totalPaidFen`, non-empty `lines`; `OrderLine`: `lineId`, `productId`, `name`, `variant`, `unitPriceFen`, `lineTotalFen`, `quantity`, `imageUrl`), `product.ts` (`Product`: `productId`, `name`, `unit`, `minQuantity` (whole number ≥ 1), `attributes[{name,value}]`, `priceTiers[{start,end,priceFen}]` with `end: 0` = open, `images`, `categoryIds`, `snapshotStatus: found | missing`).
- `api/`: `ingest.ts` (`{ type: order | snapshot, rawData: object, pageUrl, receivedAt }`), `responses.ts` (`HealthResponse`, order list `{orders:[…]}`, order detail `{order, products, warnings}` with `warnings = { missingFields, totalMismatch | null }`), `settings.ts` (update request: partial `aiKey`, `exchangeRate` > 0, `profitMargin` ≥ 0 as a ratio; response: only `aiKeyHint`, `hasAiKey`, `exchangeRate`, `profitMargin`, never the full key).
- Implemented in `packages/core/src` and exported from `index.ts`; `zod` is a dependency of `core`.
- Tests (`*.test.ts` next to each schema): accept valid, reject invalid (missing id, negative money, unknown `type`).
- **Decision:** raw payload is validated only as "an object"; the parser owns its shape (principle: extension is thin).
- **Done:** schemas + tests approved by user.

### T3. Order parser `parsers/1688/` (TDD)
**Summary:** input `order-1.json` (32 lines, 9 products), rules in `P0-FINDINGS.md` §3b and §9.
- Pure function `parseOrder(raw): ParseResult` that returns the order model plus a list of **unreadable fields** (US-1.2 "report which fields could not be read"), never throws on a missing optional field.
- Rules: fen ÷ 100; quantity `"2.0"` → 2; image `//` → `https:`; dates `YYYY-MM-DD HH:mm:ss`; discount = `allPromotionFee`; tracking = `logistics.billNo`; variants from `orderEntries[].specInfoModel.specItems`; `ret` not `SUCCESS::` is rejected before parsing.
- Product link and snapshot link each in **one function** (`buildProductUrl(productId)`, `buildSnapshotUrl(entryId)`), because the product link format is unverified.
- Totals check as a separate pure function: `Σ amount = sumProductPayment` and `sumPayment = sumProductPayment + carriage − allPromotionFee` (23270 + 2200 − 100 = 25370 on the fixture). Returns a mismatch report, never blocks (US-1.4).
- **Decisions (Dec 11, 2026):** `gmtPayment`/`gmtCreate` are China time (UTC+8), converted to UTC ISO; money from the order API is already fen, kept as is; the parser does not check `ret` (the extension's `capture-filter` already does, and the masked fixture's `ret` is fake), it only requires `data.model`; `variant` = `"specName: specValue"` joined by `", "`; `Order` gets `sellerName` and `createdAt` (T2 schemas and tests amended, needs user approval).
- Files: `order-parser.ts` (`parseOrder`), `parse-error.ts`, `links.ts` (`buildSnapshotUrl`, `buildProductUrl`), `order-totals.ts` (`checkOrderTotals(order)` returns `{expectedFen, actualFen}` or `null`, expected = Σ lines + shipping − discount); `unreadableFields` use 1688 key paths such as `carriage` or `orderEntries[0].sourceId`. Test helper: `apps/server/test/helpers/fixtures.ts`. `core` amended in T2: `Order` gained `createdAt` (required) and `sellerName` (optional).
- Workflow: Claude proposes tests + `order-1.expected.json` → **user approves** → code. Never edit a test to pass.
- **Done:** all tests green on `order-1.json`; ingesting a payload with a changed key reports the missing field instead of crashing.

### T4. Snapshot parser (TDD)
**Summary:** input `snapshot-1.json`. Product data keyed by 1688's `sourceId`, which becomes `productId` in our model.
- `parseSnapshot(raw)` → `Product` (name, `featureAttribute[]`, price tiers with `end: 0` = open, category IDs, images). `productInfo.detail` is ignored on purpose.
- Variants are **not** taken from the snapshot (only the opened line's variant is there).
- Merging rule (pure function, tested): order lines give variants; snapshot gives attributes/tiers/images; a product without a snapshot stays valid with `snapshotStatus = "missing"` so one failed snapshot never breaks the order.
- **Decisions (Dec 11, 2026):** tier prices are CNY in the snapshot, so `priceFen = Math.round(price × 100)`; a product without a snapshot has `name = ""`, `unit = ""`, `minQuantity = 1` and empty lists (the web shows "no snapshot"); with two snapshots of one product the later one wins; `Product` gained `unit` and `minQuantity` (T2 schema and tests amended, approved by the user).
- Files: `raw-readers.ts` (shared safe readers, also used by the order parser), `snapshot-parser.ts` (`parseSnapshot` returns `{product, unreadableFields}`), `product-merge.ts` (`buildProducts(order, snapshotProducts)`: one `Product` per distinct `productId` of the order, order of first appearance; snapshots of products not in the order are ignored).
- Fixture note: the masked `order-1.json` and `snapshot-1.json` do not share product ids (masked separately), so merge tests point the snapshot at a product that is in the order.
- **Done:** tests green; expected file approved.

### T5. Database
**Summary:** SQLite via Drizzle + `@libsql/client`, file in `data/app.db`.
- Tables: `raw_payloads` (kind, 1688 id, JSON, captured_at), `orders`, `order_lines`, `products`, `settings` (key/value: pairing token, AI key, default rate, margin).
- Repositories behind small interfaces (port + adapter); routes never touch Drizzle directly.
- Dedupe: order by 1688 order ID, product by `productId` (1688 `sourceId`). Re-import = **upsert that re-parses from raw**; fields owned by the user (`exchangeRate`, `warehouseFee`, `weight`, `notes`) and approved SEO content are never overwritten (US-1.3). Test this rule first (TDD, `TESTING.md`).
- Migrations generated by drizzle-kit and committed.
- **Done:** repository tests on an in-memory DB: insert, re-import keeps manual fields, products shared across two orders.

### T6. Server API (Hono)
**Summary:** one process serves API and, later, the built SPA on port 5688, bound to `127.0.0.1`.
- Structure: `app.ts` builds the Hono app (no listening), `index.ts` only starts it; use cases go in `services/` (for example `ingest-service.ts`) and routes stay wiring-only. Create these folders here, not before.
- Routes (wiring only): `POST /api/ingest`, `GET /api/health`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id` (exchange rate, warehouse fee, weight, notes), `GET /api/orders/:id/export`, `GET/PUT /api/settings`.
- Pairing token: generated on first start, stored in `settings`, required on every `/api/ingest` and from the web (same origin); CORS allows only the extension origin and localhost.
- Ingest flow: validate with `core` → store raw → parse → upsert → return `{orderId, totalsReport, unreadableFields, snapshotTargets}`. Parse failure still keeps the raw payload (re-parse later without re-capturing).
- **Open (decide here):** where "preview then Confirm" (PRD stage 2) lives. Proposal: ingest saves immediately with a `status = "imported"` and a totals flag; the web shows the red warning, and the user can delete the order. Simpler than a two-step protocol and loses no data.
- **Done:** route tests with Hono's test client (no network): bad token rejected, valid order stored, same order twice = one row.

### T7. Extension to server
**Summary:** extension already captures and runs the snapshot loop; it only needs to send. No parsing added.
- `lib/server-client.ts` (adapter around `fetch` to localhost) + token and server URL stored in `chrome.storage`; popup gets a token field and a connection indicator (US-6.3 minimal: "Tool not connected").
- "Get this order" button in the order page: sends the captured order JSON, receives `snapshotTargets` from the server (distinct `productId` → entry ID), starts the existing loop; each captured snapshot is sent as soon as it arrives.
- `host_permissions` for `http://localhost:5688/*`. Narrow entrypoint match patterns per `P0-FINDINGS.md` §6 only after 3–5 real orders confirm the URL (`PROJECT-STRUCTURE.md` §8).
- Verified by running, not TDD. The existing "download JSON" popup stays as a debug tool.
- **Done:** by hand in Chrome: click on a real order → order and snapshots appear in the DB; server stopped → clear error, nothing lost from the extension's captured entries.

### T8. Cost calculation (TDD)
**Summary:** US-3.1–3.3. Excel is the live calculator (formulas), but a pure TS function mirrors it so the web can show numbers and tests can check the Excel output.
- `calculateLandedCost(order, lines)`: `LandedCost_i = (LineTotal_i × Rate + TotalFees × LineTotal_i / ΣLineTotal) / Qty_i`, `TotalFees = domestic shipping × rate + warehouse fee`. Allocation by line value (PRD default); the allocation method is a strategy map, only `byValue` implemented.
- Edge cases: warehouse fee empty → 0, Σ = 0, rounding: allocations must sum to the total fee exactly (largest remainder on VND integers).
- Exchange rate stored per order, default = last used rate (`settings`).
- **Done:** tests approved and green, including the "allocations sum to total" property.

### T9. Translation + AI settings (E2, US-6.1)
**Summary:** PRD puts translation in M1; `PLAN.md` M1 steps omitted it. The AI provider is not chosen yet.
- **Decision needed from user:** provider/model for translation (cheap and fast is enough; literal translation of seller, status, product names, variants). Recommendation: pick one via Vercel AI SDK now, switchable later because of the port.
- `ai/` port `Translator` + one adapter; whole order in one call; structured output via Zod; numbers and codes unchanged; Chinese kept in original columns (US-2.2).
- Settings: save key (stored in `settings`, returned masked), "test key" button, model name.
- Translation is stored per field so re-import never loses it; a failed call leaves the original text and the order usable (fault tolerance).
- Tests: structure only (every field returned, numbers unchanged, retry on invalid JSON); quality judged by the user (`TESTING.md`).
- **Done:** a real order's names and variants appear in Vietnamese next to the Chinese.

### T10. Excel builder
**Summary:** ExcelJS, one builder function per sheet, composed by a top-level builder (`excel/`). Sheet 3 is a placeholder for M2.
- Sheet 1 Orders: translated + original info, CNY and VND totals, **yellow input cells** (warehouse fee, weight).
- Sheet 2 Line items: image, original and translated name, variant, unit price, quantity, line total; allocated fee, landed cost per unit, suggested price as **formulas** referencing sheets 1 and 4.
- Sheet 4 Parameters: exchange rate, margin multiplier, allocation method; changing them recalculates the file.
- Images: server downloads thumbnails from the 1688 CDN (the one allowed server-side 1688 access); a failed image leaves the cell empty.
- File name `1688_<orderId>_<date>.xlsx`; must open in Excel and Google Sheets.
- Tests: read the workbook back; sheet names and headers, yellow cells present, formula strings correct, and the computed values equal `calculateLandedCost` (T8) for the fixture.
- **Done:** user opens the file in Excel, fills the yellow cells, landed costs update.

### T11. Web app (React + Vite)
**Summary:** `apps/web`; served by the server on the same port. UI labels in Vietnamese, one strings object per screen.
- Pages: Orders (list), OrderDetail (info, lines with original + translation, totals warning in red, exchange rate / fees fields, snapshot status per product, "Dịch", "Xuất Excel"), Settings (key masked, test, model, default rate, margin).
- TanStack Query client in `api/`; types from `core` only.
- shadcn/ui + Tailwind setup is part of this task; keep screens plain.
- Verified by running.
- **Done:** whole flow usable without touching the DB or curl.

### T12. Real-order acceptance
- User captures 1–2 more real orders (ideally a 1-item order and a multi-parcel order) → mask → add as fixtures with parser tests (`TESTING.md` rule 5).
- Check against 1688: price, quantity, line total match 100% (PRD goal 2); timing for a 50-line order; try re-import and a stopped server.
- Update `P0-FINDINGS.md` §5 answers (multi-parcel tracking, product link format, old snapshots) and the entrypoint match patterns.
- **Exit criteria:** see "Done when" at the top; then mark M1 done in `PLAN.md` and start M2.

## Implementation notes (autonomous run, Dec 11, 2026)
The user asked Claude to finish T5–T11 and decide everything itself. Tests for T5–T11 were written together with the code (no per-test approval); review them.
- **T5:** tables `raw_payloads` (latest per type + id), `orders`, `order_lines`, `products`, `settings`; user-owned columns (`exchange_rate`, `warehouse_fee_vnd`, `weight_grams`, `notes`) and translations are never touched by a re-import; a `missing` product never replaces one with a snapshot. Migrations are in `apps/server/drizzle/` (generate with `pnpm --filter @cucbong/server db:generate`) and run on start. Default DB file is `data/app.db` relative to `apps/server`.
- **T6:** ingest saves immediately (no confirm step) and returns warnings plus the snapshot targets (one per product without a snapshot). The pairing token is required only on `POST /api/ingest`; every `/api` call rejects browser origins other than localhost and `chrome-extension://` (no CORS-readable data for other sites). Token is created on first start, printed at start, and shown in the web Settings page. Parse failure keeps the raw payload and answers 422. Server listens on `127.0.0.1` only. `pnpm start` runs it.
- **T7:** popup has server URL + token fields, a connection line, and one button that sends the order, shows the warnings, then starts the snapshot loop with the targets the server returned. Each snapshot is sent when it arrives; failures wait in an "unsent" queue with a retry button. The extension no longer reads the order JSON. Manifest gained `http://localhost/*` and `http://127.0.0.1/*`.
- **T8:** `calculateLandedCost` in `core`; fees = max(0, shipping − discount) × rate + warehouse fee, shared by line value with largest remainder; suggested price = unit cost × (1 + margin) rounded up to 100 VND.
- **T9:** Vercel AI SDK with the Anthropic provider, default model `claude-haiku-5-5` (constant in `ai-sdk-translator.ts`; provider and model are still the user's decision). One call per order for all distinct names/variants, up to 3 tries, nothing is written on failure. Settings API stores the key and returns only a hint; `POST /api/settings/test-key` tests it. No model setting in the UI yet.
- **T10:** four sheets (Đơn hàng, Chi tiết hàng, SEO placeholder, Tham số) with formulas that point to the Tham số sheet and the order's fee cell; yellow cells are the inputs. Formula cells also carry the TypeScript result as cached value and the file recalculates on open; Excel rounding can differ from the TypeScript value by 1 VND per line. Images are downloaded from the image CDN, failures leave the URL.
- **T11:** React + Vite + TanStack Query, plain CSS (shadcn/Tailwind left out on purpose, nothing needs them yet), no router (3 screens). All UI text is in `apps/web/src/strings.ts`.

## Handover (done: the user ran these steps and accepted M1 on Dec 11, 2026)
1. Run `pnpm build` then `pnpm start`; open `http://localhost:5688`; copy the pairing token from Settings.
2. Load `apps/extension/.output/chrome-mv3` in Chrome (reload it after the build), paste the token in the popup, open a paid order, press the button, solve a captcha by hand if one appears.
3. Paste an AI key in Settings, press "Thử khóa AI", then "Dịch" on the order. Decide the AI provider/model.
4. Press "Xuất Excel", open the file in Excel and Google Sheets, fill the yellow cells, check that numbers recalculate and match 1688.
5. T12: capture 1–2 more orders (single-line, multi-parcel), mask them, add fixtures, check prices against 1688, then mark M1 done in `PLAN.md`.

## Cleanup (folder structure, Dec 11, 2026)
Done on the M1 branch before T2 code:
- `apps/extension/lib/` split into `capture/` and `snapshot/` (moves and import fixes only; typecheck and extension build pass).
- Fixtures moved to `apps/server/test/fixtures/1688/`; `raw/` stays gitignored.
- Removed `.gitkeep` from folders that now hold files; added `.gitattributes` (LF line endings).
- `PROJECT-STRUCTURE.md`, `CLAUDE.md`, `CODING-GUIDELINES.md` (naming rules), `TESTING.md`, `SECURITY.md`, `docs/README.md` updated to match.
- Deferred on purpose: `services/`, `app.ts`, `lib/server/` are created in T6 and T7, not as empty stubs. The older `.gitkeep` files in `apps/server/src/{routes,parsers/1688,db,ai,excel}` and `apps/web/src/*` stay until their task adds files.

## Risks
| Risk | Mitigation |
| --- | --- |
| Only one order fixture, shapes may differ (1 item, several parcels, other statuses) | Parser reports unreadable fields instead of failing; add fixtures in T12 before trusting it |
| Product link format unverified | Single `buildProductUrl` function, user checks one link by hand in T12 |
| Excel formulas and TS calculation drift apart | T10 test compares workbook values with `calculateLandedCost` |
| AI provider undecided blocks T9 | Port + adapter; T9 is not on the critical path of T1–T7 |
| 1688 image CDN blocks the server download | Fall back to image URL text in the cell |
