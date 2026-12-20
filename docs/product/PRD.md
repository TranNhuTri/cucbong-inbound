# PRD – Cục Bông Inbound: 1688 order → Excel automation tool

Dec 10, 2026 · Status: v1.3 (updated after P0 spike findings: snapshot link, no description fetch) · English translation of 01-PRD.md v1.2, since changed here (the Vietnamese source needs the same update)

> Source of truth is the Vietnamese 01-PRD.md. When it changes version, re-export this file. Related: PROJECT-STRUCTURE.md.

## Overview

Phase 1 builds a local tool that fetches paid orders from 1688, translates them into Vietnamese, uses AI to write Shopee-SEO product names and descriptions, and exports a single Excel file.

**Context.** The shop (Cục Bông) sells stationery, hair accessories and gifts, importing most goods from 1688 through a forwarding warehouse. Today every order's Chinese data is copied by hand into a sheet, translated, and each product's Shopee listing is written manually.

**Problem.** One order can contain up to 50 products, so manual copying and translating is slow, error-prone on price or quantity, and Shopee content is inconsistent for SEO.

**Phase 1 goals**

1. From opening a 1688 order to a complete Excel file takes under 15 minutes for a 50-product order, including the user's review time.
2. Numeric data (price, quantity, line total) matches the 1688 order 100%.
3. Every product has a Vietnamese name and description that follow Shopee naming rules, editable by the user before export.

**In scope (phase 1)**

- Fetch order info, line items and each product's snapshot link with a desktop Chrome extension, from the order API that the order detail page itself calls.
- Fetch each product's name, attributes (specs) and variants from the order's snapshot page (交易快照). The original description is **not** fetched: the Vietnamese description is generated from the specs (decision after P0; quality improvements come in later phases).
- Translate order info into Vietnamese.
- Generate Shopee SEO content via an AI API.
- Manually enter the forwarding warehouse shipping cost per order.
- View, edit, approve content and export Excel.
- Runs on a personal machine (local web app + extension).

**Out of scope (phase 1)**

- Automatically adding to cart or paying on 1688.
- Reading data directly from the 1688 mobile app (orders placed in the app are still fetched via desktop Chrome).
- Automatically publishing products to Shopee (Shopee bulk-upload template is phase 2).
- Inventory, sales, multi-user, server deployment.
- Image processing (removing Chinese text, watermarking).

## Users and scale

One user (the shop owner), small scale: at most about 1,000 product lines per month.

| Item | Assumption |
| --- | --- |
| Users | 1 person (shop owner), on 1 computer |
| 1688 orders | Fewer than 20 per month |
| Products per order | Up to 50 lines |
| Total product lines | Up to ~1,000 per month; many are products imported before |
| Categories | Stationery, hair accessories, gifts |
| Shipping | Goods arrive at a forwarding warehouse; China → Vietnam shipping is charged by weight, differs per order, entered manually |
| Skills | Shop owner is a software developer (codes or vibe-codes); stack is TypeScript (see PROJECT-STRUCTURE.md) |
| Infrastructure | Phase 1 local; later prefer a free deployment platform |

At this scale, AI and infrastructure cost are not the main constraint. The main constraint is fetching 1688 data reliably and correctly.

## Business process

The user does only 4 manual things: place the order, open the order page, review content, and enter shipping cost when goods arrive at the warehouse. The tool does everything else.

Products whose content was approved in a previous order skip the AI step, so re-imports are faster and cost no AI tokens.

## User journey

Buying can happen anywhere (1688 web or app). Pulling the order into the tool happens in desktop Chrome, where the extension runs. Per order the user takes about 5 actions: Get order, Confirm, Generate SEO, Approve, Export.

| Stage | User does | Extension / web app does | Device |
| --- | --- | --- | --- |
| 0. Setup (once) | Run the local web app, install the extension, enter API key, exchange rate, margin multiplier, shop's common info block | Check the extension ↔ web app connection; icon turns green | Computer |
| 1. Shopping | Browse, add to cart, pay as usual | Nothing | Computer or phone app |
| 2. Get order | Open the order detail page, click "Get this order", preview, click "Confirm" | Capture the order API response; read order and lines, build each snapshot link from the line's entry ID; check totals; open each product's snapshot page in turn in a real tab (US-4.1) and capture its response, with a progress bar | Desktop Chrome |
| 3. Process | Check exchange rate, click "Generate SEO content", approve or edit each product | Translate order info; call AI for products without approved content; put products with warnings on top | Computer |
| 4. Export | Click "Export Excel", or select several orders for a combined export | Create `1688_<orderId>_<date>.xlsx` with 2 sheets: "Đơn" (pricing sheet, 100px item rows) then "Raw" (order key/value rows on top, item table below; Tên (VI) and Phân loại (VI) are GOOGLETRANSLATE formulas; the last two columns, Tên SEO and Mô tả SEO, carry the SEO content of each product on its first line, with the shop info block appended to the description and empty cells highlighted for a product without content) | Computer |
| 5. Goods arrive | Enter shipping cost and weight in the yellow cells; copy the Tên SEO and Mô tả SEO columns of the "Raw" sheet to Shopee | Excel formulas recalculate landed cost | Computer |

**Ordered on the phone app.** App orders have the same order entries, so the snapshot link is built the same way; just open the order detail page in desktop Chrome.

**Exceptions**

- Web app not running: extension shows "Tool not connected", keeps data and resends when connected (US-6.3).
- Totals mismatch: preview shows red, user can still save or cancel (US-1.4).
- Captcha while fetching snapshots: stop; user verifies on the page and clicks Continue (US-4.1).
- Snapshot error or missing data: fall back to the live product page (US-4.1).
- 1688 changes its API or UI: report exactly which fields could not be read, suggest the fallback input (US-1.2).

## User stories

Phase 1 has 6 epics with 23 user stories. Must = required for MVP; Should = do if time allows, does not block launch; Could = only if real usage needs it.

### E1. Fetch orders from 1688

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-1.1 | To pull a paid order into the tool with one action while viewing the 1688 order detail page | Extension reads the response of the order API the page calls itself, never calls internal APIs; captures all order-level and line-level fields; the snapshot link is built from the line's entry ID (`orderEntries[].id`), it is not a field of the API; order info done in under 1 minute; never asks for the 1688 password | Must |
| US-1.2 | A fallback input when the automatic way fails (paste page content, or upload 1688's order export file if one exists) | Same result as US-1.1; clearly reports which fields could not be read | Should |
| US-1.3 | No duplicates when re-fetching an existing order | Identified by 1688 order ID; ask update or skip; updating never overwrites approved SEO content | Must |
| US-1.4 | To review fetched data before saving | Show order total and total quantity; warn if the sum of lines differs from the order's goods total | Must |

### E2. Translate order info

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-2.1 | To see order info in Vietnamese: seller name, status, product names, variants (color, size, style) | Literal translation, no rewriting; numbers and codes unchanged | Must |
| US-2.2 | To keep the Chinese original next to the translation | Each translated field has a matching original column in Excel | Must |
| US-2.3 | A custom glossary (e.g. 发夹 → kẹp tóc, 便利贴 → giấy note) | Glossary terms are always translated as declared; add/edit inside the tool | Should |

### E3. Costs and landed cost

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-3.1 | To set the CNY → VND exchange rate per order (default: last used rate) | Rate stored per order; changing it recalculates VND prices | Must |
| US-3.2 | To manually fill the warehouse shipping cost (and weight) into the Excel file when goods arrive | File has dedicated colored input cells; once filled, per-line landed cost recalculates via Excel formulas, no need to return to the tool | Must |
| US-3.3 | China domestic shipping and warehouse fees allocated to each line | Allocated by line value (default, see open questions); allocations sum to the total fee | Must |
| US-3.4 | To see VND landed cost per unit and a suggested selling price | Suggested price = landed cost × configurable margin multiplier | Should |

### E4. Shopee SEO content

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-4.1 | The tool to fetch each product's name, attribute table and variants from the order's snapshot page (交易快照), i.e. the exact product version at purchase time. No description is fetched | The snapshot page is rendered by JavaScript (data comes from a signed mtop API), so the extension opens each link in a real tab and the network hook captures the page's own response; it never calls the API itself. One snapshot per distinct product ID, not per line (a 32-line order had 9 products); the snapshot only holds the variant of the line opened, so all variants come from the order API. Sequential with configurable delay (default 2–3 s, finalized after spike); on captcha stop, user verifies and clicks Continue; on snapshot error or missing data fall back to the live product page; failed products are flagged and retryable | Must |
| US-4.2 | AI to generate a Vietnamese Shopee-SEO product name and description (MVP; keywords and variant names later) | Meets the rules in "AI requirements"; runs a whole 50-product order in one go with a progress bar | Must |
| US-4.3 | To view, edit and regenerate each product's content | MVP (2026-12-16): no Draft / Approved status; content that exists is not overwritten unless the AI is told to; products with warnings shown first | Must |
| US-4.4 | Previously imported products to reuse approved content | Identified by 1688 product ID; AI not called again unless the user asks | Must |
| US-4.5 | To customize prompts and keyword sets per category | Deferred (MVP has one guideline, no category field); editable in Settings later | Deferred |
| US-4.6 | ~~To read text inside description images~~ | **Dropped** (P0 decision): the description is not fetched, so there is nothing to read. Revisit in a later phase if generated descriptions are too thin | Dropped |
| US-4.7 | The extension to save product info whenever I view a product page in Chrome | Only if snapshots often lack data in practice; stored by product ID; must not slow the page | Could |

### E5. Excel export

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-5.1 | To export one order to .xlsx | Matches the Excel structure below; file name has order ID and date; opens in Excel and Google Sheets | Must |
| US-5.2 | To export several orders (e.g. a whole month) into one file | Select by date range or by ticking orders | Should |

### E6. Settings

| ID | As the shop owner, I want… | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| US-6.1 | To enter the AI API key and choose a model once | Key stored on the machine, never shown in full again; has a "test key" button | Must |
| US-6.2 | To set defaults: exchange rate, margin multiplier, fee allocation method | Applied to new orders; does not change existing orders | Should |
| US-6.3 | To know whether the extension is connected to the web app | Extension icon shows status; when the web app is down, data is held in the extension and resent automatically on reconnect | Should |

## Data model and Excel file

Three entities: Order (1) has many Order lines (n); each Order line points to a Product. SEO content belongs to the Product, not the Order line, so re-importing a known product reuses approved content.

### Fields

| Entity | Fields from 1688 | Manual or computed fields |
| --- | --- | --- |
| Order (from order API) | Order ID, order date, payment date, seller name (original + translated), status, goods total, China domestic shipping, discount (`allPromotionFee`, not `discount`), total paid (CNY), domestic tracking number | Exchange rate, warehouse shipping cost (VND), weight (kg), notes |
| Order line (from order API) | 1688 product ID, SKU ID, product link (built from product ID), entry ID (`orderEntries[].id`, used to build the **snapshot link**), thumbnail, name (original), variant (original), unit price, quantity, line total (CNY) | Translated name and variant, allocated fee, landed cost per unit (VND), suggested price |
| Product (from snapshot page) | 1688 product ID, original name, original attribute table, original variant list, price tiers, category, snapshot images, source (snapshot or live page). No original description | SEO name, SEO description (MVP). Later: keywords, Vietnamese variant names, status |

### Excel output structure

| Sheet | One row per | Main content |
| --- | --- | --- |
| 1. Orders | Order | Translated order info, exchange rate, CNY and VND totals; **yellow manual input cells**: warehouse fee, weight |
| 2. Line items | Order line | Image, original and translated name, variant, unit price, quantity, line total; allocated fee, landed cost per unit, suggested price — computed with **Excel formulas** referencing sheet 1 |
| 3. Shopee content | Product | Product ID, 1688 link, SEO name, SEO description (MVP) |
| 4. Parameters | — | Exchange rate, margin multiplier, allocation method; changing them recalculates the whole file |

Because of the formulas, the owner only opens the file when goods arrive, fills shipping cost and weight into the yellow cells, and line landed costs update automatically.

Default allocation formula for line i:

```latex
\text{LandedCost}_i = \frac{\text{LineTotal}_i \times \text{Rate} + \text{TotalFees} \times \frac{\text{LineTotal}_i}{\sum \text{LineTotal}}}{\text{Quantity}_i}
```

Where TotalFees = (China domestic shipping × rate) + warehouse fee (VND).

## AI requirements: translation and Shopee SEO

Two separate AI tasks: literal translation of order info (cheap, fast), and rewriting product sales content (needs a better model).

|  | Translate order info | Write Shopee SEO content |
| --- | --- | --- |
| Input | Seller name, status, product names and variants | Original name, attribute table, variants (no original description, no category) |
| Method | Literal translation, glossary first; whole order in one call | Rewrite using the shop guideline, a few products per call |
| Output | Vietnamese text per field | SEO name and description (MVP) |

### Product name rules

- Vietnamese with diacritics, clear, no abbreviations, no special characters, not all caps.
- Suggested structure: product type + key features (material, style, size) + audience or use + synonyms (e.g. "kẹp tóc" and "kẹp càng cua").
- Sets are labeled "Combo" or "Bộ" with the count.
- Only state features present in the source data; never invent material, size or use.
- No brand names that are not the product's own, no "fake" or "nhái", no repeated keyword stuffing.
- Length: 20 to 120 characters, spaces included (constants in code; from third-party sources, to verify in Seller Center). Start with the main product phrase buyers search for, then material or style, then audience or use, then common synonyms; each main keyword once; a brand name only with a short Vietnamese descriptor; no emoji or decorative symbols.

### Description rules

- Open with 1–2 sentences on what the product is and what it is for, including the main keyword.
- Body as bullets: highlights, specs (size, material, color/pattern), usage or gifting ideas.
- Ending: the shop's common info block (returns, color may vary with lighting) taken from a settings template, not written by AI.
- Finally 3–5 relevant hashtags.
- Friendly tone, easy to read on a phone, no over-the-top claims ("best", "number 1").

### Automatic checks after the AI responds

- Valid JSON; missing fields → retry up to 2 times.
- Any Chinese characters left in the result → flag for review.
- Hard errors (the AI's save is rejected and nothing is stored, so it fixes and resubmits at most 3 times): empty field, Chinese characters, name too long or too short, description plus shop info block over 3,000.
- Soft warnings (saved and shown for review): banned words (a shop-chosen list, not a Shopee rule), hashtags not 3-5 (shop convention), keyword stuffing, special characters in the name.
- The shop can paste its priority keywords (from Shopee search suggestions or a keyword tool) into Settings; the AI prefers them. The AI cannot know real search volume.

### AI provider

The PRD does not fix a provider. Requirements: provider and model switchable in Settings, and token count or estimated cost recorded per order.

## Non-functional requirements

- **Account safety:** never store the 1688 password, never auto-login; the extension only reads data on pages the user is logged into and has open.
- **Platform:** Manifest V3 extension for Chrome and Chromium browsers (Edge, Cốc Cốc, Brave) on desktop; no mobile.
- **Avoid account bans:** only read the order API response the page calls itself, never call internal APIs; fetch snapshots sequentially with delay and stop on captcha; no bulk scraping.
- **Data stays local:** phase 1 stores everything on the personal machine; the extension only sends data to the local web app; one-click backup to a single file.
- **Easy to deploy later:** separate data collection (extension), processing (backend) and UI, so they can move to a free platform without a rewrite.
- **Fault tolerance:** one failing product (snapshot or AI call) does not break the order; each product can be retried.
- **Cost:** infrastructure 0 VND; pay only for AI API usage.
- **Testability:** sample data (order API JSON, snapshot HTML) from 1–2 real orders; parsing is testable with samples without opening 1688.

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| 1688 changes its internal order API or snapshot page structure without notice | Data fetch fails or is incomplete | Keep parsing in one place for quick fixes; test with samples; fallback input (US-1.2); totals mismatch warning (US-1.4) |
| Captcha when opening many snapshot tabs in a row | Cannot get product specs | Snapshots live in the transaction area, expected to be less protected than product pages (to verify by hand in P0); delay; stop for user verification; fall back to live product page |
| Snapshot missing fields (attributes, variants) | AI lacks facts | Supplement from live product page; if frequent, build US-4.7 |
| Generated description is thin because it relies on specs only | Poor, generic SEO content | Accepted for now; improve prompts and add sources in later phases |
| AI invents specs | Wrong info, customer complaints | Prompt forbids inventing; a person reads the content before using it |

## Open questions

- [ ] Does 1688 offer buyers an order export to Excel? If so, use it as the fallback input.
- [ ] Allocate warehouse fee by line value (default) or by per-product weight? Weight is more accurate but requires weighing each item.
- [ ] Does the warehouse charge other fees (service, wooden crating, insurance) needing their own columns?
- [ ] Can one 1688 order arrive as several parcels with separate fees? If so, the fee cell must accept multiple entries.
- [ ] What is the shop's common info block at the end of descriptions (returns, commitments)?
- [ ] Pick 1–2 real 1688 orders as test samples.

**Technical assumptions to confirm during implementation.** These do not block starting; solve issues as they arise.

- [x] The order API returns product ID and SKU ID per line. It does **not** return a snapshot link: it is built as `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=<orderEntries[].id>` (`spm` is only tracking).
- [x] Snapshot pages need JavaScript (client-rendered, redirect to `air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html`, data from `mtop.1688.mtopordersnapshotservice.view`). The server cannot fetch the HTML; use a real tab.
- [x] Snapshots contain product name, attribute list (`featureAttribute`), variants (`specInfoModel`), price tiers, category, images. The description (`detail`) exists but is intentionally ignored.
- [x] Order API money values are in fen (1/100 CNY): divide by 100. Order discount is `allPromotionFee`; `sumPayment = sumProductPayment + carriage − allPromotionFee`. The order API has no product-page link; build it from `sourceId` (format unverified).
- [x] Snapshot `categoryList` has IDs only, no names: **resolved (M2, 2026-12-16): no category field; the AI infers the product type from name and specs.**
- [ ] Safe delay when opening ~50 snapshots in a row, and captcha behavior (manual test by the user).
- [ ] How long snapshots of old orders remain accessible.
- [x] Domestic tracking number: `model.logistics.billNo` in the Chinese order API (confirmed on a shipped order). Multi-parcel orders still unchecked.
- [ ] Where the snapshot loop runs: content script, background tab, or offscreen document.

See `docs/plan/P0-FINDINGS.md` for the field map.

## Roadmap

1. **Extension spike (P0)** on the order detail page: record the order API and snapshot page structure, save sample data.
2. **Milestone 1 – Order to Excel:** E1, E2, E3, US-5.1, US-6.1. Result: Excel with sheets 1, 2, 4 from real data.
3. **Milestone 2 – SEO content:** E4 and sheet 3. Result: a 50-product order with all content approved.
4. **Milestone 3 – Polish:** remaining Should stories, real use on 2–3 orders, bug fixing.
5. **Phase 2:** deploy to a free platform, export Shopee bulk-upload template.

## Glossary (key terms)

| Chinese | Vietnamese | English |
| --- | --- | --- |
| 订单 | Đơn hàng | Order |
| 交易快照 | Snapshot giao dịch | Transaction snapshot (product page saved at order time) |
| 规格 / 型号 | Phân loại / Mẫu | Variant / Model |
| 单价 | Đơn giá | Unit price |
| 数量 | Số lượng | Quantity |
| 金额 / 小计 | Thành tiền | Line total |
| 运费 | Phí vận chuyển | Shipping fee (China domestic) |
| 实付款 | Tổng thanh toán | Total paid |
| 卖家 / 供应商 | Người bán | Seller / Supplier |
| 物流单号 | Mã vận đơn | Tracking number |


