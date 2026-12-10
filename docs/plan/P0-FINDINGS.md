# P0 findings (draft)

Dec 10, 2026 · Status: draft from 1 order capture and 1 snapshot capture. Finalize after T3/T4/T5 (see `P0-SPIKE.md`). No personal data here; values stay in `apps/server/test/fixtures/raw/` (gitignored).

## 1. How 1688 serves the data
- Pages call signed **mtop** APIs on `h5api.m.1688.com`. Responses use an envelope with `ret: ["SUCCESS::..."]`; failures (e.g. `ORDER_DATA_ERROR`) must be ignored.
- The extension only observes: a MAIN-world script wraps `fetch` / `XMLHttpRequest`. It never sends its own requests.

## 2. APIs worth capturing (allowlist in `apps/extension/lib/capture-filter.ts`)
| API (path contains) | Holds | Notes |
| --- | --- | --- |
| `com.alibaba.shared.trade.service.mtoporderservice.queryorder` | Order + lines, Chinese original | **Preferred** by the parser |
| `mtop.1688.mtoporderservice.queryorder` | Same order, 1688 machine-translated to Vietnamese | Ignore for data; may be useful as a cross-check only |
| `querydeliveryorderpacklist` | Delivery / parcel info | Tracking number not yet confirmed; needs a shipped order |
| `mtop.1688.mtopordersnapshotservice.view/1.0/` | Snapshot of the product at purchase time | Captured only when the snapshot page is opened |

Noise removed by the filter: on a real order page 17 responses became 3; on a snapshot page 3 became 1.

## 3. Snapshot verdict
- The product link in order data is the live product page, **not** the snapshot.
- Snapshot link is built: `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=<orderEntries[].id>`. `spm` is tracking only.
- It redirects to `air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html`, a **client-rendered** page. HTML contains no product data, so the server cannot fetch it.
- Strategy: the extension opens each link in a real tab, sequentially, with delay, stop on captcha; the hook captures `mtopordersnapshotservice.view`. No self-made API calls.
- Snapshot fields we use: `productInfo.productName`, `featureAttribute[]` (attributes), `specInfoModel.specItems[]` (variants), `tradeInfo.priceRange[]` / `unit` / `currency` / `minQuantity`, `categoryList`, `snapshotImages[]`, `gmtCreate`, `isOldSnapshot`.
- `productInfo.detail` (description) is present but **intentionally ignored** (decision below).

## 4. Decisions
1. Do not fetch or use the product description. The AI writes the Vietnamese description from the specs. US-4.6 (read text in description images) is dropped. Improving thin descriptions is deferred to later phases.
2. Keep raw captures unchanged; the server parser (`parsers/1688/`) is the only code that knows these formats.
3. Prefer the Chinese order API; the Vietnamese copy is 1688's machine translation.

## 5. Still unknown
- Safe delay between snapshot tabs and captcha behavior (user tests 3–5 by hand, slowly, no scripts).
- How long snapshots of old orders stay accessible (try an old order).
- Domestic tracking number location (needs a shipped order).
- Where the tab loop runs: background service worker (likely) vs content script.
- How dense the attribute table is across product types (capture 2–3 other products).
- Field map for every PRD field (T3): single-item order and a second order still needed.

## 6. Entrypoint match patterns
Currently broad: `*://*.1688.com/*` for both scripts. Narrow after the order detail URL and the snapshot URL are confirmed on 3–5 orders.

## 7. SEO prompt trial (T6)
Not started. Input will be: original name, attribute list, variants, category. No description.
