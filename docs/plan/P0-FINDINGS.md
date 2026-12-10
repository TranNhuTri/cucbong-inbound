# P0 findings (draft)

Dec 10, 2026 · Status: draft from 1 order capture and 1 snapshot capture; field map (3b) added. Finalize after T3/T4/T5 (see `P0-SPIKE.md`). No personal data here; values stay in `apps/server/test/fixtures/raw/` (gitignored).

## 1. How 1688 serves the data
- Pages call signed **mtop** APIs on `h5api.m.1688.com`. Responses use an envelope with `ret: ["SUCCESS::..."]`; failures (e.g. `ORDER_DATA_ERROR`) must be ignored.
- The extension only observes: a MAIN-world script wraps `fetch` / `XMLHttpRequest`. It never sends its own requests.

## 2. APIs worth capturing (allowlist in `apps/extension/lib/capture-filter.ts`)
| API (path contains) | Holds | Notes |
| --- | --- | --- |
| `com.alibaba.shared.trade.service.mtoporderservice.queryorder` | Order + lines, Chinese original | **Preferred** by the parser |
| `mtop.1688.mtoporderservice.queryorder` | Same order, 1688 machine-translated to Vietnamese | **Not captured.** Identical structure (same 105 model keys, 34 entry keys); only the text language differs |
| `querydeliveryorderpacklist` | Parcel list (`model[]` with `mailNo`, `logisticsIndex`) | **Not captured.** For a one-parcel order it only repeats the tracking number from the order API. Re-add if a multi-parcel order needs it |
| `mtop.1688.mtopordersnapshotservice.view/1.0/` | Snapshot of the product at purchase time | Captured only when the snapshot page is opened |

Noise removed by the filter: on a real order page 17 responses became 3; on a snapshot page 3 became 1. After narrowing the allowlist, an order page should keep 1 (the Chinese order API).

**Domestic tracking number** (confirmed on a shipped order): `data.model.logistics.billNo`, next to `logisticsCompanyName`, `logisticsCompanyNo`, `logisticsId`, `logisticsBillCount`. Also repeated per line at `orderEntries[].extensionInfo.entryExtension.trackingNo` and in `withModules.logisticInfo.logistics.billNo`.

## 3. Snapshot verdict
- The order API has **no** product-page link field. Build the live link from `orderEntries[].sourceId` (assumed `https://detail.1688.com/offer/<sourceId>.html`, not yet verified). It is not the snapshot link.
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
- Where the tab loop runs: background service worker (likely) vs content script.
- How dense the attribute table is across product types (capture 2–3 other products).
- Field map (section 3b) is done from 1 order; a single-item order and a second order would confirm it (skipped for now).
- Category has only numeric IDs (`categoryList`), no names. Decide: user picks the category in the web app, or infer it from name/attributes.
- Product link format `detail.1688.com/offer/<sourceId>.html` is assumed, not verified.

## 6. Entrypoint match patterns
Currently broad: `*://*.1688.com/*` for both scripts. Narrow after the order detail URL and the snapshot URL are confirmed on 3–5 orders.

## 7. SEO prompt trial (T6): dropped from P0
Moved to M2 (decided Dec 11, 2026). Input will be: original name, attribute list, variants, category. No description.
