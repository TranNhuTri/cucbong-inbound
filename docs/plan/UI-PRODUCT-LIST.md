# UI: product list and product detail page

**Status:** planned (2026-12-21), nothing implemented yet. Decisions D1-D3 below are proposals, waiting for the user.

## Goal
An order can hold several lines (variants) of the same product. Today the order page shows every line in one table and, below it, one SEO form per product. Change the web so that:
- the order page shows a **list of products** (one row per `productId`, its variants grouped);
- to edit a product's SEO name or description, the user opens a **product detail page**;
- the SEO content the AI saves is **accepted by default**, with no review step (the MVP already has no approval status, so only the help text changes).

## Scope
- Web only (`apps/web`). No change to the server, `packages/core`, the database or the Excel export: the order detail response already has `lines`, `products` and `seo`, and `PATCH /api/products/:id/seo` already saves a product's content.
- Out of scope: approval status, bulk edit, autosave of the SEO form, new MCP tools.

## Design
**Order page** (`/orders/:orderId`): keeps the price summary, the inputs form (rate, warehouse fee, weight, notes) and the Excel button. The lines table and the SEO cards are replaced by a product list. Each row: image, original name, SEO name (shortened), number of variants and total quantity, a status badge (has content / has warnings / empty), and a link to the detail page. The card with the "copy command for AI" button and the "x/y products have content" count stays. Order: products with warnings first, then empty ones, then the rest (same as today).

**Product detail page** (`/orders/:orderId/products/:productId`): back link to the order; the product's variants (price, quantity); attributes, price tiers and images from the snapshot; the SEO editor (name, description, character counters, shop info block, warnings, Save button). It refreshes every few seconds like the order page, and a draft the person is typing is never overwritten.

## Decisions to confirm
| ID | Question | Default if not answered |
| --- | --- | --- |
| D1 | A product is one `productId`; its lines are the variants | Yes |
| D2 | Detail page shows 1688 attributes and price tiers, not only variants and the SEO form | Show both |
| D3 | SEO form keeps the manual Save button (no autosave) | Keep Save |

## Tasks
Each task is its own branch from up-to-date `main` and its own PR. T2 and T3 own different files, so they run in parallel (one agent and one worktree each) after T1 is merged.

| Task | What | Files it owns | Runs |
| --- | --- | --- | --- |
| T1 Foundation | Route `/orders/:orderId/products/:productId` in `App.tsx` with a placeholder page; a function that groups `lines` by `productId` (TDD); all new Vietnamese strings in `strings.ts` | `App.tsx`, `strings.ts`, `orders/group-lines.*` | First, merge before T2 and T3 |
| T2 Product list | `ProductListSection` replaces `LinesTable` and `SeoSection` in `OrderDetailPage`; keep the AI command card and the count; sort as above; change the help text to "used as is; open a product to edit" | `OrderDetailPage.tsx`, new `ProductListSection.tsx` | Parallel with T3 |
| T3 Product detail | `ProductDetailPage` and `SeoEditor` (extracted from `SeoCard`); back link; not-found state; refresh without losing the draft | new `ProductDetailPage.tsx`, new `SeoEditor.tsx` | Parallel with T2 |
| T4 Wrap-up | `pnpm lint`, `typecheck`, `test`, `build`; user checks in the browser on a real order (one with many variants, one with 50 products); update `M2-SEO-CONTENT.md` and the `CLAUDE.md` status | docs | After T2 and T3 are merged |

## Tests
TDD only for the grouping function (T1), per `TESTING.md`. UI is checked by hand. Pending user checks: list and detail pages on a real order, editing and saving a SEO name and description, refresh while typing.

## Next step
The user confirms D1-D3; then start T1.
