# P0 findings

Dec 11, 2026 · Status: **final, approved by the user on Dec 11, 2026**. Based on 1 order (32 lines, 9 products) and 1 snapshot; the field map was re-checked against the committed mock fixtures `order-1.json` / `snapshot-1.json`. More orders can only add edge cases, not change the design. No personal data here; raw values stay in `apps/server/test/fixtures/raw/` (gitignored).

## 1. How 1688 serves the data
- Pages call signed **mtop** APIs on `h5api.m.1688.com`. Responses use an envelope with `ret: ["SUCCESS::..."]`; failures (e.g. `ORDER_DATA_ERROR`) must be ignored.
- The extension only observes: a MAIN-world script wraps `fetch` / `XMLHttpRequest`. It never sends its own requests.

## 2. APIs worth capturing (allowlist in `apps/extension/lib/capture/capture-filter.ts`)
| API (path contains) | Holds | Notes |
| --- | --- | --- |
| `com.alibaba.shared.trade.service.mtoporderservice.queryorder` | Order + lines, Chinese original | **Preferred** by the parser |
| `mtop.1688.mtoporderservice.queryorder` | Same order, 1688 machine-translated to Vietnamese | **Not captured.** Identical structure (same 105 model keys, 34 entry keys); only the text language differs |
| `querydeliveryorderpacklist` | Parcel list (`model[]` with `mailNo`, `logisticsIndex`) | **Not captured.** For a one-parcel order it only repeats the tracking number from the order API. Re-add if a multi-parcel order needs it |
| `mtop.1688.mtopordersnapshotservice.view/1.0/` | Snapshot of the product at purchase time | Captured only when the snapshot page is opened |

Noise removed by the filter: on a real order page 17 responses became 3; on a snapshot page 3 became 1. After narrowing the allowlist, an order page should keep 1 (the Chinese order API).

**Domestic tracking number** (confirmed on a shipped order): `data.model.logistics.billNo`, next to `logisticsCompanyName`, `logisticsCompanyNo`, `logisticsId`, `logisticsBillCount`. Also repeated per line at `orderEntries[].extensionInfo.entryExtension.trackingNo` and in `withModules.logisticInfo.logistics.billNo`.

## 3. Snapshot verdict
- The order API has **no** product-page link field. Build the live product link from `orderEntries[].sourceId` (assumed `https://detail.1688.com/offer/<sourceId>.html`, not verified; the parser should make it a single function so it is easy to fix). It is not the snapshot link.
- One snapshot per **product**, not per line: a 32-line order had 9 distinct `sourceId`. Dedupe by `sourceId` and open one snapshot per product (use any line's `id`). This cuts tab opens and captcha risk.
- Snapshot `specInfoModel.specItems` holds only the variant of the line whose snapshot was opened, **not** the full variant list. Take all variants from the order API (`orderEntries[].specInfoModel.specItems`).
- Snapshot link is built: `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=<orderEntries[].id>`. `spm` is tracking only.
- It redirects to `air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html`, a **client-rendered** page. HTML contains no product data, so the server cannot fetch it.
- Strategy: the extension opens each link in a real tab, sequentially, with delay, stop on captcha; the hook captures `mtopordersnapshotservice.view`. No self-made API calls.
- Snapshot fields we use: `productInfo.productName`, `featureAttribute[]` (attributes), `specInfoModel.specItems[]` (variants), `tradeInfo.priceRange[]` / `unit` / `currency` / `minQuantity`, `categoryList`, `snapshotImages[]`, `gmtCreate`, `isOldSnapshot`.
- `productInfo.detail` (description) is present but **intentionally ignored** (decision below).

## 3b. Field map (PRD field → source)
Checked on 1 order (32 lines, 9 products) and 1 snapshot; the snapshot's `snapshotModel.sourceId` matches the order lines' `sourceId`, and name, seller, unit and creation date agree. Paths are under `data.model` (Chinese order API) unless marked *Snapshot* (`data` of `mtopordersnapshotservice.view`).

**Parsing rules (found by checking real data):**
- **Money is in fen (1/100 CNY).** `price` `"200"` = 2.00 CNY, matching the snapshot tier price 2. Divide every amount by 100. Quantity is a string like `"2.0"`.
- **The order-level deduction is `allPromotionFee`** (equals `orderPromotionsFee`), not `discount` (always `"0"` here). Identity: `sumPayment = sumProductPayment + carriage − allPromotionFee` (23270 + 2200 − 100 = 25370).
- **Totals check (US-1.4):** sum of `orderEntries[].amount` = `sumProductPayment`. The sum of `actualPayFee` is lower (promotion already deducted), so do not compare with it.
- `orderEntries[].imageUrl` starts with `//`; prepend `https:`.
- Dates are `YYYY-MM-DD HH:mm:ss` strings.

| PRD field | Source | Note |
| --- | --- | --- |
| Order ID | `id` | |
| Order date / payment date | `gmtCreate` / `gmtPayment` | |
| Seller name (original) | `sellerCompanyName` | `sellerLoginId` also exists |
| Status | `status`, `statusLabel` | |
| Goods total | `sumProductPayment` | ÷100 |
| China domestic shipping | `carriage` | ÷100 |
| Discount | `allPromotionFee` | ÷100; not `discount` |
| Total paid | `sumPayment` | ÷100 |
| Domestic tracking number | `logistics.billNo` | multi-parcel unchecked |
| 1688 product ID | `orderEntries[].sourceId` | |
| SKU ID | `orderEntries[].skuId` (also `specId`) | present on all lines |
| Entry ID (snapshot link) | `orderEntries[].id` | |
| Product link | built from `sourceId` | assumed format, unverified |
| Thumbnail | `orderEntries[].imageUrl` | add `https:` |
| Name (original) | `orderEntries[].productName` | |
| Variant (original) | `orderEntries[].specInfoModel.specItems[]` (`specName`, `specValue`) | |
| Unit price / quantity / line total | `price` / `quantity` / `amount` | ÷100 for money |
| Product name for AI | *Snapshot* `productInfo.productName` | same as order line name |
| Attribute table | *Snapshot* `productInfo.featureAttribute[]` (`name`, `value`) | |
| Price tiers | *Snapshot* `tradeInfo.priceRange[]` (`begin`, `end`, `price`; `end` 0 = open) | price in CNY, not fen |
| Category | *Snapshot* `productInfo.categoryList` | **IDs only, no names** (see section 5) |
| Snapshot images | *Snapshot* `snapshotImages[]` | |

## 4. Decisions
1. Do not fetch or use the product description. The AI writes the Vietnamese description from the specs. US-4.6 (read text in description images) is dropped. Improving thin descriptions is deferred to later phases.
2. Keep raw captures unchanged; the server parser (`parsers/1688/`) is the only code that knows these formats.
3. Prefer the Chinese order API; the Vietnamese copy is 1688's machine translation.

## 5. Still unknown
- ~~Safe delay between snapshot tabs and captcha behavior~~ Answered Dec 11, 2026: the built loop (random 2–4.5 s between tabs, one at a time) ran in real Chrome with no captcha on snapshot pages. If one appears the loop pauses and the user drags the slider by hand; selectors for it are unverified (30 s timeout is the fallback).
- How long snapshots of old orders stay accessible (try an old order).
- Orders split into several parcels: does `logistics.billNo` hold one code, and do `entryExtension.trackingNo` differ per line? (needs a multi-parcel order; if so, re-add `querydeliveryorderpacklist`).
- ~~Where the tab loop runs~~ Decided and tested: background service worker.
- How dense the attribute table is across product types (capture 2–3 other products).
- Field map (section 3b) comes from 1 order and is confirmed by the mock fixtures; a single-item order and a second order would confirm edge cases. Not blocking: add them as fixtures when the parser tests need a new shape.
- Category has only numeric IDs (`categoryList`), no names. Decide: user picks the category in the web app, or infer it from name/attributes.
- Product link format `detail.1688.com/offer/<sourceId>.html` is assumed, not verified.

## 6. Entrypoint match patterns
Currently broad: `*://*.1688.com/*` for both scripts. The page URLs seen in the captures are:
- Order detail: `https://air.1688.com/app/ctf-page/trade-order-detail/index.html`
- Snapshot (after redirect): `https://air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html`

Recommendation for M1: narrow to `*://air.1688.com/app/ctf-page/trade-order-detail/*` and `*://air.1688.com/app/ctf-page/trade-migration/*`. Keep the broad pattern until 3–5 real orders confirm the order page URL never differs (older orders may use another page).

## 7. SEO prompt trial (T6): dropped from P0
Moved to M2 (decided Dec 11, 2026). Input will be: original name, attribute list, variants, category. No description.

## 8. Exit criteria check (P0)
| Criterion | Result |
| --- | --- |
| Mock fixtures committed | Done: `order-1.json` (32 lines, 9 products) and `snapshot-1.json`, generated by `scripts/mask-fixture.mjs` and reviewed clean |
| Every PRD field mapped to JSON, snapshot or missing | Done (section 3b). **Nothing is missing**; the only gap is category *names* (IDs only), see section 5 |
| Snapshot strategy decided | Done: needed for attributes and price tiers; real tabs, one per product, sequential with delay, pause on captcha (section 3) |

## 9. Handoff to M1 (what the parser and server must know)
- All amounts and quantities arrive as **strings**; ids (`orderEntries[].id`, `sourceId`) are strings too. Money is in fen: divide by 100. Quantity can be `"2.0"`.
- Dedupe orders by `model.id`; dedupe products by `sourceId`. Never overwrite approved SEO content on re-import (US-1.3, US-4.3).
- Totals check (US-1.4): sum of `orderEntries[].amount` = `sumProductPayment`, and `sumPayment = sumProductPayment + carriage − allPromotionFee`. Verified on the fixture (23270 + 2200 − 100 = 25370).
- The snapshot only has the variant of the line that was opened: take all variants from the order API.
- Failures to ignore: responses whose `ret` is not `SUCCESS::…`.
- Open items that need a real order, not a decision: multi-parcel tracking numbers, how long old snapshots stay available, the real captcha selectors, category names.
- Prompt design and AI quality are tested by hand in M2, not with fixtures.
