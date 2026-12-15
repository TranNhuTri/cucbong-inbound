# M2 detail: SEO content through an MCP server

Parent: `PLAN.md`. Scope: E4 (US-4.2, 4.3, 4.4; US-4.5 see D5) and Excel sheet 3.
**Done when:** a 50-product order has all content approved and exported in sheet 3.
Out of M2: US-4.6 (dropped), US-4.7 (extension saves product pages), glossary US-2.3, translation of order info, Shopee bulk-upload template (phase 2).

**Plan written 2026-12-15 (replaces the earlier "server calls the AI API" plan). Nothing is built yet. Decisions D1-D10 below wait for the user.**

## Approach
The service does not call an AI model. It runs an **MCP server** (Model Context Protocol) next to the web API. A staff member connects their own AI client (Claude Desktop, Claude Code, or another MCP client) with a personal MCP token, then asks it, for example, "write SEO content for order 123". The client calls our tools to read the products, writes the Vietnamese text, and saves drafts through a tool. The review and approval stay in the web app, done by a human.

```
Staff AI client ──MCP (HTTPS, bearer token)──▶ /mcp on the Render server ──▶ Neon Postgres
                                                  ▲                           ▲
Staff browser ──────────── web app (review, approve, export Excel) ───────────┘
```

| Gain | Cost / limit |
| --- | --- |
| No AI key, no AI bill and no model choice in the service; the shop uses subscriptions it already has | The content quality and the speed depend on each staff member's AI client and chat; there is no server-side progress bar |
| Smaller server (no generator, job state, retry code) | Staff need a one-time setup (token plus client config) |
| AI never sees more than the tools return (no contact data, D11) | Some clients (browser connectors) may need OAuth; see D3 |

## Starting point (what M1 and M4 left us)
- `Product` (from the snapshot): `name`, `attributes[]`, `priceTiers`, `images`, `categoryIds`. Variants come from `order.lines[].variant` and `variantVi`. The server stores no contact keys (D11 of M4).
- Hosted Hono app with sessions, per-user hashed tokens (extension token pattern, D8 of M4), roles manager/staff, Postgres repositories, Excel sheet 3 as a placeholder (`SHEET.seo` in `workbook-builder.ts`).
- Old AI code: `apps/server/src/ai/` (`translator.ts`, `ai-sdk-translator.ts`, packages `ai` and `@ai-sdk/anthropic`). AI routes are not exposed since M4 (D4). Decision D9 covers cleanup.
- SEO content belongs to the **Product**, not the order line (PRD data model), so a known product reuses approved content (US-4.4).

## Status
| Task | State |
| --- | --- |
| T0 Spike: MCP over HTTP from a real client | Not started |
| T1 Core schemas | Not started |
| T2 Database | Not started |
| T3 Guidelines and checks | Not started |
| T4 SEO service (tool logic) | Not started |
| T5 MCP server, token and tools | Not started |
| T6 Web: token page and review UI | Not started |
| T7 Excel sheet 3 | Not started |
| T8 Real-order acceptance and prompt tuning | Not started |

## Decisions to confirm before T1 (proposed answers)
| # | Question | Proposal |
| --- | --- | --- |
| D1 | Category (stationery / hair accessories / gifts): who decides? | The staff member sets it per product in the web app (with "set for all" and a default of the last one used). The tools return an error "category not set" instead of letting the AI guess. |
| D2 | Where does the MCP server run? | **Remote**: Streamable HTTP endpoint `/mcp` in the existing Hono app on Render, **stateless** (no MCP sessions, so a sleeping free instance and restarts do not break clients). Alternative: a small local stdio package that calls our REST API (no OAuth issue, but needs Node on every machine). T0 decides after a real test. |
| D3 | Authentication | A new **MCP token** per user: shown once, stored as a SHA-256 hash, revocable, dies with a disabled user; sent as `Authorization: Bearer`. It is a different token type from the extension token, so each can be revoked alone. Clients that only accept OAuth (some browser connectors) are **not** supported in M2; OAuth is a later option. T0 checks which clients accept a bearer header. |
| D4 | Least privilege: which tools exist? | Read: `list_orders`, `get_order_products`, `get_seo_guidelines`. Write: `save_seo_drafts`. **No approve, unapprove, delete, user or settings tools.** Approval is human-only in the web app. Details in T5. |
| D5 | Editable prompts per category (US-4.5) | Default guidelines per category are code constants served by `get_seo_guidelines` (tuned in T8). Editing them in Settings moves to M3. The shop info block (returns, colour note) **is** editable in M2 because the description ends with it, and code appends it, not the AI. |
| D6 | Regenerate a draft | No history. `save_seo_drafts` replaces a **draft** only; an approved product is skipped and reported as `approved_skipped`; a human must "Unapprove" first. |
| D7 | Max product-name length | Setting `seoNameMaxLength`, default 120; **the user verifies Shopee's current limit in Seller Center**. The check only warns, never cuts. |
| D8 | Who may use MCP? | Any active user (manager or staff) with their own token. The manager sees in the users page which users have an active MCP token and can revoke it. Each saved draft records the user and the client name. |
| D9 | Old AI code and packages | Remove `ai`, `@ai-sdk/anthropic`, the translator and the AI-key settings code in a separate chore PR after T5 (nothing in M4 uses them). Translation of order info is not planned; revisit later, possibly also through MCP. |
| D10 | Rate and size limits | `/mcp` has its own rate limit per token; `save_seo_drafts` accepts at most 10 products per call and each text field has a length cap; request body capped. Tool results never exceed a set size (long attribute lists are cut with a note). |

## Tools (proposed contract, finalized in T1)
All tools check the token, use the same repositories as the web app and return text the AI can act on.

| Tool | Input | Returns |
| --- | --- | --- |
| `list_orders` | optional `limit` | Recent orders: id, date, product count, how many products still lack approved content. No contact data. |
| `get_order_products` | `orderId`, optional `onlyMissing` (default true) | Per distinct product without approved content: `productId`, original name, attributes, variants (original and Vietnamese if known), category (or `category_not_set`). Skips approved products (US-4.4). |
| `get_seo_guidelines` | `category` | The rules text for that category: name structure, description structure, keyword rules, banned words, name limit, hashtag rule, "never invent specs", output shape. The shop info block is **not** included (code appends it). |
| `save_seo_drafts` | `orderId`, `items[]` (max 10): `productId`, `name`, `opening`, `bullets[]`, `hashtags[]`, `keywords[]`, `variantNames[{original, vi}]` | Per item: `saved` / `approved_skipped` / `rejected` plus warnings (Chinese characters, name too long, banned word, bad hashtags, missing field). The AI fixes and resubmits items with warnings. |

An MCP **prompt** `write_seo_for_order(orderId)` bundles the steps (fetch missing products, read guidelines per category, write, save, fix warnings, repeat in batches of 3-5) so staff type one command.

## Order and dependencies
```
T0 ─▶ T1 ─▶ T2 ─▶ T4 ─▶ T5 ─▶ T6 ─▶ T8
       └──▶ T3 ──┘       └──▶ T7 ──┘
```
Vertical slice first: T0-T5 give "an AI client saves drafts for one order". Then T6 (screen) and T7 (Excel).

## Tasks

### T0. Spike: MCP over HTTP from a real client
**Summary:** prove the transport and the auth before designing around it. Not TDD, throwaway code in a branch.
- A minimal stateless `/mcp` route with one fake tool and a hard-coded bearer check, using the official TypeScript MCP SDK (`@modelcontextprotocol/sdk`, **verify the current package, version and Hono adapter**).
- Try Claude Code and Claude Desktop (and any client the staff actually use) against the local server, then against Render. Record: which clients accept a custom `Authorization` header, whether a cold Render start (about 1 minute) makes the client time out or retry, behaviour behind Render's proxy, and the maximum tool-result size that works well.
- Output: a **Summary** in this file (same style as `P0-SPIKE.md`) and a go/no-go on D2 and D3. If remote bearer fails on the clients that matter, fall back to the local stdio package.
- **Done:** the user approves the summary.

### T1. Core schemas (TDD)
**Summary:** types live only in `packages/core`.
- `models/seo-content.ts`: `SeoContent` = `{ productId, name, description, keywords[], variantNames[{ original, vi }], category, status: draft | approved, warnings[], createdBy, client, createdAt, updatedAt }`. `warnings` are codes (`contains_chinese`, `name_too_long`, `banned_word`, `bad_hashtags`, `missing_field`) so the web shows them in Vietnamese.
- `models/seo-category.ts`: `stationery | hair_accessories | gifts`.
- `mcp/`: input and output schemas of the four tools (Zod), reused by the MCP server and its tests.
- `api/`: content update request (partial fields and `category`), approve/unapprove, MCP token create/info/revoke (token only in the created response), order detail gains `seo: Record<productId, SeoContent>`.
- Settings gain `seoNameMaxLength` and `shopInfoBlock`. **No AI key or model setting.**
- **Done:** schemas and tests approved by the user.

### T2. Database (TDD for the rules)
**Summary:** new tables `product_seo` (keyed by `productId`) and `mcp_tokens`; no change to `products`, so re-import cannot touch SEO content.
- `product_seo` columns: content fields (keywords and variant names as JSON), `category`, `status`, `warningsJson`, `createdBy`, `client`, `approvedBy`, `approvedAt`, timestamps.
- `mcp_tokens`: same shape as extension tokens (hash only, `lastUsedAt`, `revokedAt`), one active token per user.
- Migrations run by hand with the migration role (as in `DEPLOY.md`).
- Repository rules, tested on an in-memory DB: saving a draft **never overwrites** `approved`; approve and unapprove record who and when; user edits keep `draft` unless approved; a second order with the same product finds the existing content (US-4.4); a revoked or disabled-user token fails.
- **Done:** repository tests green; migration generated by Drizzle.

### T3. Guidelines and checks (TDD, pure functions)
**Summary:** everything that does not need the network or an AI.
- `seo/guidelines.ts`: `buildGuidelines(category, settings)` returns the rules text (shared block plus per-category block). Tested by checking required rules appear; the wording is tuned in T8, not locked by tests.
- `seo/assemble-description.ts`: the AI gives the opening, bullets and hashtags; **code** appends the shop info block, so the AI cannot change it.
- `seo/checks.ts`: `checkSeoContent(content, settings) -> warnings[]`: Chinese characters anywhere, name over max length, banned words (`nhái`, `fake`, `best`, "số 1", etc., one constant), hashtags not 3-5, empty fields.
- **Done:** tests approved by the user, then code.

### T4. SEO service (tool logic, no MCP types)
**Summary:** plain service functions the MCP tools and the web routes both call, in `services/seo-service.ts`.
- `getProductsNeedingSeo(orderId)`, `saveDrafts(orderId, items, actor)`, `approve`, `unapprove`, `updateContent`, `setCategory`.
- `saveDrafts` validates, assembles the description, runs `checkSeoContent`, saves drafts, skips approved ones and returns a per-item result. A failing item does not stop the others (fault tolerance).
- Tests use an in-memory DB: skips approved, flags Chinese text, caps at 10, one bad item does not stop the rest, a product not in the order is rejected.
- **Done:** service tests green.

### T5. MCP server, token and tools
**Summary:** transport and auth around T4; the only place that knows MCP.
- `mcp/server.ts`: registers the four tools and the prompt from T1 schemas; `routes/mcp.ts` mounts `/mcp` (stateless Streamable HTTP) with MCP-token middleware, per-token rate limit (D10) and no cookie auth (so the CSRF `Origin` rule is not bypassed or weakened; document why).
- `routes/mcp-token.ts`: create, info, revoke for the signed-in user; the manager can revoke any user's token.
- Logging records ids and tool names only, never product text or tokens (SECURITY.md).
- **Done:** tests with the SDK's in-memory client: no or wrong token = 401; revoked or disabled user = 401; staff cannot call a tool that does not exist; the tool list contains exactly the four tools (no approve); approved product is never overwritten; oversize input rejected; logs contain no token or content. Plus a manual run from the clients found in T0.

### T6. Web: token page and review UI
**Summary:** not TDD (UI), typecheck, build and a manual run.
- Settings: "Kết nối AI (MCP)": create or revoke my token (shown once), copy-paste setup snippets for each supported client, the one-line command to type in the AI client, and a warning not to share the token. Users page (manager): shows who has an active token, revoke button.
- Order detail "Nội dung SEO" section: instead of a generate button, a "Sao chép lệnh cho AI" button and a refresh (poll every few seconds while the section is open) so drafts appear when the AI saves them. A card per product: image, original name, category dropdown (+ "set for all"), editable name (live count vs max), description, keywords, Vietnamese variants, warnings, status badge, buttons Duyệt / Bỏ duyệt. No "regenerate" button: regenerating is done by asking the AI again.
- Products with warnings first; "Duyệt tất cả sản phẩm không có cảnh báo" shortcut for the 50-product case.
- Settings: name limit and shop info block.
- **Done:** typecheck and build pass; the user tries it in a browser.

### T7. Excel sheet 3 (TDD)
**Summary:** replace the placeholder in `workbook-builder.ts`.
- Columns per PRD: product ID, 1688 link (`buildProductUrl`), category, SEO name, SEO description, keywords, Vietnamese variants, status. Text columns wrapped; description column wide.
- Unapproved products are exported with status "Nháp" and highlighted, so the file is never silently missing products.
- Tests extend `workbook-builder.test.ts`: one row per distinct product, approved vs draft, empty state.
- **Done:** workbook tests green; opened in Excel by the user.

### T8. Real-order acceptance and prompt tuning
**Summary:** same as M1's T12; this is where the guideline wording is decided, now with the AI clients the staff really use.
- Two or three staff set up a token, run the command on a real order (ideally the 50-product one), read the output, and report what is wrong (tone, invented specs, thin descriptions, name structure, a client that loses context on 50 products). Claude adjusts the guideline constants; each adjustment is a small commit.
- Check: no invented specs, no Chinese left, names within the limit, how many calls and how long a 50-product order takes (record in docs).
- **Done when:** all products of a real order are approved and sheet 3 is correct in Excel. Then mark M2 done in `PLAN.md` and `CLAUDE.md`.

## Security notes (add to `SECURITY.md` in T5)
- The MCP token is a credential: hashed at rest, shown once, revocable, never logged, not sent anywhere except `/mcp`.
- Tool results contain text copied from 1688 (product names, attributes). It is **untrusted data** and can contain instructions aimed at the AI (prompt injection). The blast radius is limited by design: tools can only read products and save drafts, never approve, delete, change settings or reach other systems; every draft is checked by code and reviewed by a human before export.
- The AI client may keep chat history on the staff member's side: tool results must not include contact data (the server already does not store it).
- Stateless `/mcp` and the free Render plan: expect a first call to be slow after sleeping; T0 measures it.

## Who does what
| Step | Owner |
| --- | --- |
| Approve decisions D1-D10, the tool contract, schemas and tests (TDD gate) | User |
| Write tests, code, typecheck | Claude |
| Try the clients in T0 and T8; verify Shopee's name-length limit; judge content quality | User (with staff) |

## Risks
| Risk | Plan |
| --- | --- |
| A client cannot send a bearer header or needs OAuth | T0 finds out first; fallback is the local stdio package; OAuth is a later option |
| Free Render sleeping makes the first MCP call fail or time out | Stateless server, T0 measures; tell staff to open the web app first or retry; paid plan is the D14 option from M4 |
| Content quality varies by client and by how the staff phrase the request | The MCP prompt gives one standard command; guidelines and automatic checks are the same for everyone; human approval stays |
| Prompt injection through 1688 text | Least-privilege tools, no approve tool, checks and human review (see Security notes) |
| A long chat loses context on 50 products | Batches of 3-5 in the MCP prompt, max 10 per save call; T8 records what works |
| Thin descriptions because only specs are available | Accepted in the PRD; tune guidelines in T8; if still poor, a later phase adds sources |
| AI invents specs | Guidelines forbid it; every product needs manual approval; the attribute table is the only fact source |
