# M2 detail: SEO content through an MCP server

Parent: `PLAN.md`. Scope: E4 (US-4.2, 4.3, 4.4; US-4.5 see D5) and Excel sheet 3.
**Done when:** every product of a 50-product order has an SEO name and an SEO description, and sheet 3 shows them.

**MVP scope (user, 2026-12-16):** a Product gains exactly **two** attributes, `seoName` and `seoDescription`, written by the AI from the product's name and specs. **No** category, approval status, keywords, Vietnamese variant names or author tracking. Each of these can be added later behind a nullable column; none is needed to reach the done-when above.
Out of M2: US-4.6 (dropped), US-4.7 (extension saves product pages), glossary US-2.3, translation of order info, Shopee bulk-upload template (phase 2).

**Plan written 2026-12-15 (replaces the earlier "server calls the AI API" plan). Only the T0 spike is done; T1 is planned in detail. Decisions D1-D10 below wait for the user. MCP research update of 2026-12-16 is in its own section below; it changes the SDK choice and raises open question O1 (shared credential on claude.ai).**

## Approach
The service does not call an AI model. It runs an **MCP server** (Model Context Protocol) next to the web API. A staff member connects their own AI client (Claude Desktop, Claude Code, or another MCP client) with a personal MCP token, then asks it, for example, "write SEO content for order 123". The client calls our tools to read the products, writes the Vietnamese text, and saves the SEO name and description through a tool. A human reads and edits them in the web app and exports the Excel.

```
Staff AI client ──MCP (HTTPS, bearer token)──▶ /mcp on the Render server ──▶ Neon Postgres
                                                  ▲                           ▲
Staff browser ──────────── web app (read, edit, export Excel) ───────────┘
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
- SEO content belongs to the **Product**, not the order line (PRD data model), so a known product reuses existing content (US-4.4).

## Status
| Task | State |
| --- | --- |
| T0 Spike: MCP over HTTP from real AI apps | Done 2026-12-16, **Summary waiting for user approval** (some measurements not recorded, see Summary) |
| T1 Core schemas | Merged (PR #25). Core and full-repo tests, lint, typecheck and build passed. |
| T2 Database | Done 2026-12-16, merged (PR #26): tests first, then tables and repositories; migration `0001` run on Neon by the user; CI green |
| T3 Guidelines and checks | Merged (PR #27). D11-D13 are the current defaults. Verify Shopee limits in Seller Center. |
| T4 SEO service (tool logic) | Done 2026-12-18. All 12 service tests and the full local suite passed. |
| T5 MCP server, token and tools | Implemented 2026-12-20 on `feat/m2-t5-mcp-server`; automated checks pass; **manual run from the Claude apps pending** |
| T6 Web: token page and SEO edit UI | Implemented 2026-12-20 on `feat/m2-t6-web-seo`; automated checks pass; **manual browser check pending** |
| T7 Excel sheet 3 | **Done (2026-12-20)**: two columns of the "Raw" sheet (user decision); PR #32; automated checks pass; the user asked to mark it done |
| T8 Real-order acceptance and prompt tuning | Run by the user on 2026-12-21, result "quite good"; details still to record (see T8 section); guide in `M2-T8-GUIDE.md` |

## Research update (2026-12-16): what the latest MCP docs change
Sources were read on 2026-12-16 (links at the end). Items marked **[unverified]** come from a summary or a search snippet, not from the page text; T0 must confirm them.

### 1. Protocol: spec 2026-07-28 is final and stateless
- The spec `2026-07-28` was released on 2026-07-28 (final, not a release candidate). Streamable HTTP no longer has sessions: no `initialize` handshake and no `Mcp-Session-Id` header (SEP-2567, SEP-2575). Every request carries the protocol version and client capabilities in `_meta`. Any request can land on any instance. **This matches our "stateless `/mcp`" decision (D2) and now is the default behaviour, not a workaround.**
- New in the spec that we must respect: servers MUST implement `server/discover`; every result has `resultType`; list results need `ttlMs` and `cacheScope` (SEP-2549); POST requests carry `Mcp-Method` and `Mcp-Name` headers (SEP-2243); `ping`, stream resumability and the HTTP GET stream are gone; HTTP+SSE transport is deprecated (SEP-2596). **The SDK handles these; we should not hand-write them.**
- Backward compatibility with older clients (2025-06-18, 2025-11-25) is **not stated** in the pages read. The claude.ai connector docs still cite spec 2025-11-25. So the Claude apps may speak an older version: T0 must record which protocol version each app uses (new question Q6).
- Authorization: Dynamic Client Registration (DCR) is deprecated in favour of Client ID Metadata Documents (CIMD); issuer checks (`iss`) were added. The pages say nothing about static Bearer tokens or API keys, so Bearer is outside the spec's auth flow but is still allowed by the apps (see section 3).

### 2. SDK: use v2, not `@modelcontextprotocol/sdk` v1 [changes T0 and T5]
- **v2 is the stable line** (released 2026-07-27, implements 2026-07-28). Latest seen on GitHub: `@modelcontextprotocol/server` 2.5.0 (2026-12-08). Packages: `@modelcontextprotocol/server`, `@modelcontextprotocol/hono`, `@modelcontextprotocol/client` (for our own tests), plus `/node`, `/express`, `/fastify`.
- **v1 (`@modelcontextprotocol/sdk`, latest seen 1.32.2) is maintenance-only**, with bug and security fixes "for at least six months" after v2, so until about 2027-01-27. It implements 2025-11-25 and 2026-07-28 support is not planned. **Do not build M2 on v1**; keep it only as a comparison in T0.
- `@hono/mcp` is no longer the documented Hono route (the SDK ships `@modelcontextprotocol/hono`). Its status is unknown [unverified]; T0 does not need to test it unless v2 fails.
- Stateless pattern in v2 (from the SDK docs): `createMcpHandler(() => { const server = new McpServer({...}); server.registerTool(...); return server; })` creates a fresh server **per request**, mounted with `app.all('/mcp', c => handler.fetch(c.req.raw, ...))`. No transport object, no session id generator. Tools use `registerTool(name, { description, inputSchema: z.object({...}) }, handler)` and prompts use `registerPrompt`. Schemas use **Zod v4** (`import * as z from 'zod/v4'`).
- `createMcpHonoApp()` adds JSON parsing and **Host/Origin validation, bound to 127.0.0.1 by default**. For Render we must pass `host: '0.0.0.0'` and `allowedHosts: [our Render hostname]`, or requests behind the proxy are rejected. This is part of Q5 (proxy). Note this validation is a different mechanism from our `/api/*` Origin check; T5 documents both.
- `createMcpHandler` defaults to `legacy: 'stateless'`, which also serves 2025-era clients per request; `legacy: 'reject'` refuses them. **We keep the default**, so an app that still speaks an older version keeps working.
- Our `packages/core` already uses Zod; check the version matches v4 before T1.

### 3. Claude apps: what the docs say about Bearer headers [changes D3, D8 and T6]
| Topic | Finding |
| --- | --- |
| claude.ai and Claude Desktop | **Same account-level connector config**; remote connectors are brokered by Anthropic's cloud, not by the user's machine. Local `claude_desktop_config.json` is a separate path for local servers only. So Desktop needs no separate remote test beyond confirming it sees the connector. |
| Request headers | Available on Free, Pro, Max, Ultra, Team and Enterprise (docs wording). A search snippet said "beta, limited organizations" **[unverified, contradicts the docs]**; T0 checks on the real account. Up to **4 headers**. `Authorization` is an approved name; other names need Anthropic approval. The user types the full value, including `Bearer `. Values are stored encrypted and never shown again. |
| **Shared credential** | Docs: on Team and Enterprise "everyone in the organization uses that credential" and "don't use it to identify the user... use OAuth instead". An Owner enters it once. On Pro/Max the individual adds their own. **So a per-user MCP token does not work on a Team claude.ai connector.** See O1 below. |
| Cannot edit | A connector's authentication cannot be changed after adding; remove and re-add (matters for token rotation, put in T6 instructions). |
| Network | Connection comes from Anthropic's cloud IPs, must be on **HTTPS port 443**. A URL ending in `/sse` selects the deprecated SSE transport; `/mcp` is fine. |
| OAuth (if ever needed) | CIMD (recommended) or DCR; callback `https://claude.ai/api/mcp/auth_callback`; PKCE S256 required; discovery via `401` + `WWW-Authenticate ... resource_metadata`; endpoints time out after 10 s. `Authorization` cannot be set as a header on an OAuth connection. |
| Claude Code header | `claude mcp add --transport http NAME URL --header "Authorization: Bearer TOKEN"` (short flags `-t`, `-H`); `add-json` takes `{"type":"http","url":...,"headers":{...}}` (`streamable-http` is an alias of `http`). Scopes: `local` (default), `project` (`.mcp.json`), `user`. `.mcp.json` supports `${VAR}` in `url` and `headers`, so a project file can hold the token as an env var instead of in git. |
| Claude Code 401 | Summary says a configured `Authorization` header is kept and **not replaced by OAuth**, and a rejected header shows a failed connection **[unverified summary]**. This is the opposite of the earlier report that advertising OAuth makes it ignore the header; T0's OAuth test settles it. |
| Claude Code limits | HTTP response timeout 60 s by default (raise with `MCP_TIMEOUT` or the server's `timeout`); no-progress idle timeout 5 min on HTTP; **default max output 25,000 tokens** (`MAX_MCP_OUTPUT_TOKENS`); text over 50,000 characters is saved to a file and replaced by a reference; a server can raise a tool's limit with `_meta["anthropic/maxResultSizeChars"]` up to 500,000. Warning at 10,000 tokens. Prompts appear as `/mcp__server__prompt`. Claude Code **v2.1.265+** tries HTTP then falls back to SSE. |
| claude.ai limits | Tool timeout and result size are **not in the docs**: T0 measures them. |

### 4. Consequences for the plan
- **Cold start vs the 60 s response timeout.** Render free wakes in about 1 minute and Claude Code's HTTP response timeout is 60 s by default. The first call after sleep can fail on a timing edge. Mitigations to test in T0: staff open the web app first; the setup text sets a larger `timeout` for Claude Code; a paid Render plan (D14 of M4).
- **Result size.** Keep each `get_order_products` result well under about 50,000 characters, and test sizes in T0 around both the 25,000-token and the 50,000-character thresholds of Claude Code (not only 5 to 100 KB).
- **Single point to design: O1.** Decide how identity works if claude.ai only supports one shared header per connector:
  - **A (simple):** each staff member adds their own connector with their own token (works on Free, Pro and Max, where the individual adds it; on Team/Enterprise only an Owner adds it, so every member would share one token).
  - **B (shared token):** one shop token for the whole team; drafts record "MCP" as the author, not a person; revoking it cuts everyone off. Acceptable for a single-shop tool, but D8 (who saved what) is lost.
  - **C (OAuth):** the only way to get per-user identity on a Team connector; costs a login and consent flow, CIMD or DCR support, and a token endpoint. Out of M2 unless the user wants it.
  - Which plan the shop uses (Team or personal) decides this. T0 records the plan.
  - **O1 closed (user, 2026-12-16):** the shop uses the **Pro** plan (each person adds their own connector, so option A works) and authorship of drafts is not tracked. No OAuth, no shared-token workaround.

### Sources read
- MCP spec 2026-07-28 announcement: https://blog.modelcontextprotocol.io/posts/2026-07-28/ and changelog https://modelcontextprotocol.io/specification/2026-07-28/changelog
- Claude custom connectors: https://claude.com/docs/connectors/custom/add-unlisted , https://claude.com/docs/connectors/building/authentication , https://support.claude.com/en/articles/11175166-custom-connectors
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- TypeScript SDK: https://github.com/modelcontextprotocol/typescript-sdk , https://ts.sdk.modelcontextprotocol.io/v2/serving/hono.html
- Not read: the 2026-07-28 spec transport and authorization pages (the exact backward-compatibility rules), npm metadata (all returned 403), Anthropic outbound IP list.

## Research update 2 (2026-12-16): Shopee rules and SEO practice

Source quality: **no official Shopee page was reached.** Everything below comes from seller blogs and tool vendors. Shopee does not publish its ranking algorithm, so weights quoted by blogs (for example "relevance 40%") have no primary source and are **not** used. Items marked "verify" must be checked by the user in Seller Center (the listing form), and the numbers live in one constants file, so a correction is a one-line change.

| Topic | Finding | Confidence | Used how |
| --- | --- | --- | --- |
| Name max | 120 characters, spaces included (many sources; an old guide says 80, a vendor says 150) | Fairly sure, **verify** | `MAX_NAME_CHARS = 120` (unchanged) |
| Name min | 10 for a normal shop, 20 for Shopee Mall (sources disagree) | Mixed, **verify** | New `MIN_NAME_CHARS = 20` (safe for both); lower to 10 if the shop is not Mall |
| Description max | 3,000 characters, spaces included | Fairly sure, **verify** | `MAX_DESCRIPTION_CHARS = 3000` (unchanged) |
| Description min | Not found in any source | Unknown | Not enforced; **verify** whether Seller Center requires one |
| Hashtags | No official limit found; an old guide says up to 20 | None | 3-5 stays a **shop convention**, a soft warning, documented as such |
| Name rules | Vietnamese with diacritics, no abbreviations, matches the pictures, no special characters; keyword spam is a policy violation (listing limits, removal from Mall and Favourite Shop); a brand name needs a short Vietnamese descriptor next to it | Consistent across sources | Guideline rules plus soft checks |
| Banned words | Sources list **banned products**, not banned words in text. Nothing confirms that "best" or "số 1" is punished | Unverified | Kept as a short shop-chosen list and a **soft** warning |
| Ranking | Keyword relevance of the name is the most cited factor; sales, click and conversion rate, ratings, response rate and cancellation rate also count | Consistent, weights unknown | The text can only help relevance and clicks; the rest is outside this tool |
| Name shape | Main keyword first, then material or style, then audience or use, then common synonyms; one main phrase, no repeated keyword; readable for a person | Consistent | Name formula in the guideline |
| Description shape | Main keyword in the first sentences; specs, use, policy; relevant hashtags at the end | Consistent | Description template in the guideline |
| Attributes | One source says full attributes on the listing form help the algorithm | Weak | Out of scope (the listing form is not our two fields) |
| Variation name | A third-party source says 30 characters | Weak | Deferred with Vietnamese variant names |

**What the tool cannot do:** know which keywords buyers search most, or the best name length. Real keywords have to come from the user (Shopee search suggestions or a keyword tool); see D12. The text improves how Shopee understands the product and how likely a buyer is to click; price, reviews and sales decide the rest. The plan does not promise a ranking.

Sources: Shopee blog (product description), BigSeller (naming, SEO scoring), Viettel Store, FPT Shop (policy), Misa eShop (naming formula), BrandsVietnam, Hashmeta, Shopdora, Tan Phat Digital (character counter).

## Decisions to confirm before T1 (proposed answers)
| # | Question | Proposal |
| --- | --- | --- |
| D1 | Category (stationery / hair accessories / gifts) | **Decided (user, 2026-12-16): no category field.** The AI recognises the product type from its name and specs; the guideline carries a short hint per type. Dropped: the dropdown, "category not set" state, three guideline blocks, and the open question about `categoryList` having IDs only. If T8 shows quality differs by type, add a nullable column then. |
| D2 | Where does the MCP server run? | **Remote**: Streamable HTTP endpoint `/mcp` in the existing Hono app on Render, **stateless** (no MCP sessions, so a sleeping free instance and restarts do not break clients). Alternative: a small local stdio package that calls our REST API (no OAuth issue, but needs Node on every machine). T0 decides after a real test. **T0 result (2026-12-16):** remote and stateless works with SDK v2 on Hono 5 and was accepted by Claude Code, claude.ai and Claude Desktop in the user's manual test; provisional go, waiting for the user to approve the T0 Summary. |
| D3 | Authentication, and which AI apps are supported | **Decided (user, 2026-12-16): staff use Anthropic's Claude apps (claude.ai custom connector, Claude Desktop, Claude Code); research says all three accept a custom Bearer header, so M2 builds Bearer only.** Any other app that can send a custom header works at no extra cost but is not a target. **Bearer token** per user: shown once, stored as a SHA-256 hash, revocable, dies with a disabled user, sent as `Authorization: Bearer ...`. Vendor docs say claude.ai connectors have a "Request headers" field (the user types the full value, including the word `Bearer`) and Claude Code takes `--header`; **T0 must confirm both**. **OAuth is not part of M2**; it stays a fallback only if T0 shows one of the three apps cannot send the header, and would then sit behind the same token middleware so tools and permissions stay the same. The first version does **not** advertise OAuth metadata, because a report says Claude Code may then ignore the configured header (T0 checks this). **Update 2026-12-16:** the Claude Code docs summary says a configured `Authorization` header is kept, and claude.ai request headers are **one shared credential per connector** (org-wide on Team and Enterprise), so per-user tokens need OAuth there; see open question O1 in "Research update". **T0 result (2026-12-16):** the Bearer header worked from the three Claude apps in the user's manual test, and Claude Code kept using it; provisional go for Bearer only, OAuth stays out of M2. Whether OAuth discovery makes an app ignore the header was **not recorded**. O1 stays open. |
| D4 | Least privilege: which tools exist? | Read: `list_orders`, `get_order_products`, `get_seo_guidelines`. Write: `save_seo_content`. **No delete, user or settings tools.** Humans edit in the web app. Details in T5. |
| D5 | Editable prompts (US-4.5) | One default guideline text in code, served by `get_seo_guidelines` (tuned in T8). Editing it in Settings moves to M3. The shop info block (returns, colour note) **is** editable in M2; code appends it when the description is shown and exported, it is **not stored** and the AI never writes it. |
| D6 | Overwrite rule (replaces "approved is never overwritten") | **No approval status (user, 2026-12-16).** A product that already has content is protected by default: `save_seo_content` skips it and reports `already_has_content`, unless the call passes `overwrite: true`. So a person's edit, or content reused from an earlier order (US-4.4), is not lost by accident. Re-import never touches it. To regenerate, ask the AI to overwrite. No history. |
| D7 | Max name and description length | **Decided (user, 2026-12-16): name at most 120 characters, description at most 3,000.** Constants in code (`MAX_NAME_CHARS`, `MAX_DESCRIPTION_CHARS`), no setting. Text over the limit is `rejected` with a reason so the AI shortens and resubmits. The 3,000 also has to hold the shop info block that code appends, so a check warns when description plus block is over 3,000. Research update 2: sources agree on 120 and 3,000 (third-party only), and add a minimum name length (`MIN_NAME_CHARS = 20`, see D13). The user still verifies the limits in Seller Center; if they differ, the constants change in one place. |
| D8 | Who may use MCP? | Any active user (manager or staff) with their own token. The manager sees in the users page which users have an active MCP token and can revoke it. **Decided (user, 2026-12-16): drafts do not record who or which client created them** (no `createdBy`, no `client`), so O1 no longer blocks anything. The token still identifies a user for access and revocation only. |
| D9 | Old AI code and packages | Remove `ai`, `@ai-sdk/anthropic`, the translator and the AI-key settings code in a separate chore PR after T5 (nothing in M4 uses them). Translation of order info is not planned; revisit later, possibly also through MCP. |
| D10 | Rate and size limits | `/mcp` has its own rate limit per token; `save_seo_content` accepts at most 10 products per call and each text field has a length cap; request body capped. Tool results never exceed 45,000 characters (long attribute lists are cut with a note). |
| D11 | Which problems stop a save (user's idea, 2026-12-16: the AI loops until the content passes) | **Proposed default, waiting for the user.** The loop is driven by the AI client, not by us (the server has no AI). The server only checks and answers precisely. **Hard errors, the item is `rejected` and nothing is stored** (so a bad text never replaces a good one): empty field, Chinese characters, name too long, name too short, description plus shop info block too long. **Soft warnings, the item is saved and the warning is returned and shown on the web:** banned word, hashtags not 3-5, keyword stuffing, special characters in the name. Reason: the hard rules are what Shopee refuses; the soft ones are shop conventions or heuristics that can be wrong (a real brand called "Best"), and blocking them would trap the AI. The guideline tells the AI to fix and resubmit a rejected item **at most 3 times**, then stop and tell the user which products failed and why (the server cannot enforce this; it is an instruction). A person editing on the web may save with warnings. `reason` carries a precise sentence ("name is 134 characters, maximum 120, remove 14") so the AI can fix it. |
| D12 | Priority keywords (real search data) | **Proposed, waiting for the user.** A shop setting `priorityKeywords` (free text, up to 2,000 characters, for example one group per product type) that the user fills from Shopee search suggestions or a keyword tool. `get_seo_guidelines` includes it, so the AI prefers those phrases. Without it the AI only guesses keywords. This is the one lever that uses real buyer search data; it costs one setting field (T4 and T6). If the user declines, staff can paste keywords into the chat. |
| D13 | New checks from the Shopee research | Warning codes added to core in T3 (test first): `name_too_short` (hard, under `MIN_NAME_CHARS = 20`), `keyword_stuffing` (soft, a meaningful word used more than twice in the name), `bad_name_chars` (soft, emoji or decorative symbols or an all-caps name; the allowed set is letters, digits, spaces and `- , . ( ) / + %`, **a guess because Shopee does not publish it**). Hashtag 3-5 and the banned-word list are documented as shop choices, not Shopee rules. |

## Tools (proposed contract, finalized in T1)
All tools check the token, use the same repositories as the web app and return text the AI can act on.

| Tool | Input | Returns |
| --- | --- | --- |
| `list_orders` | optional `limit` | Recent orders: id, date, product count, how many products still have no SEO content. No contact data. |
| `get_order_products` | `orderId`, optional `onlyMissing` (default true) | Per distinct product (without content when `onlyMissing`): `productId`, original name, attributes, original variants. |
| `get_seo_guidelines` | none | The rules text: name formula, description template, keyword rules (including the shop's priority keywords, D12), banned words, limits and the remaining character budget, hashtag rule, product-type hints, "never invent specs", the retry rule, output shape. The shop info block is **not** included (code appends it). |
| `save_seo_content` | `orderId`, `items[]` (max 10): `productId`, `name`, `description`; optional `overwrite` (default false) | Per item: `saved` / `already_has_content` / `rejected` plus warnings and a reason. Hard errors (D11) are `rejected` and nothing is stored; soft warnings are saved and returned. The AI fixes and resubmits a rejected item (at most 3 times). |

An MCP **prompt** `write_seo_for_order(orderId)` bundles the steps (fetch missing products, read guidelines, write, save, fix warnings, repeat in batches of 3-5) so staff type one command.

## Order and dependencies
```
T0 ─▶ T1 ─▶ T2 ─▶ T4 ─▶ T5 ─▶ T6 ─▶ T8
       └──▶ T3 ──┘       └──▶ T7 ──┘
```
Vertical slice first: T0-T5 give "an AI client saves SEO name and description for one order". Then T6 (screen) and T7 (Excel).

## Tasks

### T0. Spike: MCP over HTTP from real AI apps
**Summary:** prove the transport and the auth before designing around it. Not TDD, throwaway code on a branch `spike/m2-t0-mcp` that is **not merged**; only the written summary is merged. No database and no real data. Reader-friendly version of this plan (Vietnamese): the review page shared with the user.
- A minimal stateless `/mcp` route mounted outside `/api/*` (so the app's Origin check and CORS do not apply), with a throwaway Bearer token from an env var and three fake tools: `ping`, `big_result(kb)`, `slow(ms)`, plus one fake MCP prompt. Official TypeScript SDK **v2**: `@modelcontextprotocol/server` and `@modelcontextprotocol/hono` (2.5.0 seen on 2026-12-08), using `createMcpHandler` and `createMcpHonoApp` with `host: '0.0.0.0'` and `allowedHosts`. Compare once with v1 `@modelcontextprotocol/sdk` (1.32.2, maintenance only, no 2026-07-28 support) to record the difference; `@hono/mcp` only if v2 fails. **Verify v2 works with Hono 5 on Node 22 and behind Render's proxy.** See "Research update".
- **Questions:** Q1 can Hono 5 serve stateless Streamable HTTP, with which package; Q2 which AI apps accept a custom Bearer header; Q3 what each app does on a Render cold start (about 1 minute); Q4 how large a tool result stays usable; Q5 what changes behind Render's proxy (including the Host/Origin validation of `createMcpHonoApp`); Q6 which MCP protocol version each Claude app speaks and whether it works with a 2026-07-28 server; Q7 whether claude.ai Request headers are really available on the user's plan (docs say all plans, a snippet says beta) and whether the header is one shared credential for the org (O1); Q8 whether a first call after cold start fits Claude Code's 60 s response timeout, and whether a larger `timeout` fixes it; result sizes around Claude Code's 25,000-token and 50,000-character thresholds.
- **Test environments:** local (automatic script using the SDK's own client, then the AI apps), then a **temporary Render service** from the spike branch with no `DATABASE_URL` and only a throwaway `SPIKE_TOKEN` that the user enters in Render. The production service is not touched. Delete the temporary service after the run.
- **AI app matrix (all three Claude apps are required):** MCP Inspector (neutral reference), **Claude Code** (`claude mcp add --transport http ... --header`; also try `add-json` with a `headers` object, since a report says `--header` failed in some versions), **claude.ai custom connector with Request headers** (it connects from Anthropic's cloud, so it can only be tested against the temporary Render service, not localhost; check whether the account plan or an organization admin is required), **Claude Desktop**. Record app version and date for each, and the Claude plan used (free, personal paid or team), because connector availability may depend on it.
- **OAuth interaction test:** run the server once with no OAuth metadata (the default) and once with minimal OAuth discovery turned on, and record whether Claude Code and claude.ai still use the configured header. This decides whether tier 2 can be added later without breaking tier 1.
- Also record: cold-start wait and retry behaviour (at least 2 runs after 15+ minutes asleep), the client timeout for `slow(30000/60000/90000)`, result size limits (5/20/50/100 KB), the token never appearing in Render logs, `/mcp` rejecting cookies, and bad requests failing cleanly.
- Output: a **Summary** in this file (same style as `P0-SPIKE.md`): versions, a table of AI app by result with the working setup steps, measured values, go/no-go on D2 and D3, and what changes in T5 and T6. If remote Bearer fails on the apps that matter, the options are tier 2 (OAuth) or the local stdio package.
- **Go rules:** claude.ai, Claude Desktop and Claude Code all work with Bearer over HTTPS and the cold start is survivable = go. An app needs a different setup but still accepts Bearer = go with setup notes per app (T6). One of the three accepts only OAuth = the user chooses between building OAuth and the stdio package.
- Housekeeping: disk space on `C:` was almost full, so move the pnpm and npm caches to `D:` before installing; delete the temporary Render service, the throwaway token and the spike branch when the summary is approved.
- **Done:** the user approves the summary.

#### T0 Summary (2026-12-16)
**State:** spike run finished. The Summary below waits for the user's approval; it records only what was measured or reported. Gaps are listed explicitly.

**Setup that was tested**
| Item | Value |
| --- | --- |
| Runtime and libs | Node 22.14, pnpm 12.28, Hono 5.0.1, `@hono/node-server` 2.1.11, `@modelcontextprotocol/server` 2.5.0, `@modelcontextprotocol/hono` 2.0.2, `@modelcontextprotocol/client` 2.5.0 (tests only), zod 4.6.7 |
| Apps | Claude Code 2.1.348 (version checked by Claude), claude.ai custom connector and Claude Desktop (versions and plan **not recorded**) |
| Where | Local, then a temporary Render free web service in Singapore, branch `spike/m2-t0-mcp`, no database |
| Render settings | Build `npm install -g pnpm@12 && pnpm install --frozen-lockfile --filter . --filter "@cucbong/spike-mcp..."`, start `pnpm --filter @cucbong/spike-mcp start`, env `NODE_VERSION=22`, `HOST=0.0.0.0`, `SPIKE_TOKEN`, health check path empty |
| Server shape | `createMcpHandler(() => buildServer())` (a fresh `McpServer` per request), `createMcpHonoApp`, a Bearer middleware in front, `app.all('/mcp', c => handler.fetch(c.req.raw, { parsedBody }))`, outside `/api/*` |

**Results**
| # | Question | Result |
| --- | --- | --- |
| Q1 | Can Hono 5 on Node 22 serve stateless Streamable HTTP, with which package? | **Yes, with SDK v2** (`@modelcontextprotocol/server` + `@modelcontextprotocol/hono`). pnpm warns that `@modelcontextprotocol/hono` 2.0.2 wants `hono ^4.11.4`; it ran fine on Hono 5.0.1 in every test. `@hono/mcp` and SDK v1 were **not tried** (v2 worked, so no need). |
| Local tests (SDK client, both eras) | `ping`, `big_result` 5/20/50/100 KB (all intact), `slow`, prompt list and get, invalid input rejected: **all passed** for a 2025-era client (`2025-11-25`) and a client pinned to `2026-07-28`. |
| Bad requests (local) | No token, wrong token, token without `Bearer ` and cookie-only all give **401**; invalid JSON and wrong JSON-RPC shape give 400; GET and DELETE give 405; a 5 MiB body gives 413; the server stayed healthy. |
| Log hygiene (local) | The log held no token and no `Bearer` (ids, method names, protocol, user agent and timing only). Render log check: **not recorded**. |
| Q5 | What changes behind the proxy? | `createMcpHonoApp` validates the `Host` header (403 `Invalid Host` for an unlisted host) and the check **also covers `/health`**. The spike used `HOST=0.0.0.0` with no `ALLOWED_HOSTS` on Render; the allowed-host run on Render was **not recorded**. Locally an unlisted Host got 403 and a listed one 200. |
| Q6 | Which protocol version does each app speak? | **Claude Code 2.1.348 speaks `2026-07-28`** (server log `proto=2026-07-28`). claude.ai and Claude Desktop: **not recorded**. |
| Q2 | Which apps accept a custom Bearer header? | **User reported (2026-12-16) that the manual tests passed on Render for Claude Code, claude.ai and Claude Desktop with the Bearer header**, including the prompt. Exact setup details per app were not recorded; the setup steps used are in "Setup steps to reuse" below. |
| Prompts | | Claude Code lists the prompt as `/mcp__<server>__<prompt>` (double underscores, here `/mcp__spike__spike_hello`); typing `/` shows `/<server>:<prompt> (MCP)`. claude.ai attaches prompts from the **+** menu, "Add from <connector>" (taken from third-party documentation; the user's test was reported as passing). |

**Not recorded (decide: measure now, or accept and re-measure in T8)**
- Cold start: wait time and retry behaviour per app after 15+ minutes asleep (Q3), and whether the first call fits Claude Code's 60 s response timeout.
- `slow(30000/60000/90000)` timeout per app.
- Result-size limits per app (only the SDK client was measured, up to 100 KB).
- Claude plan, whether claude.ai "Request headers" is beta, its exact label, and whether `Authorization` was accepted without approval (Q7).
- OAuth discovery run (does an app still use the header when the server advertises OAuth?).
- Claude Desktop and claude.ai protocol versions, and the Render log check for the token.

**Go / no-go (provisional, waiting for the user's approval)**
- **D2: go.** Remote, stateless `/mcp` in the Hono app on Render works with SDK v2.
- **D3: go with Bearer only.** All three apps accepted the header in the user's test. OAuth stays out of M2. **O1 (shared claude.ai credential) is not settled**: it depends on the Claude plan, which was not recorded.

**What changes in T5 and T6**
- T5: use SDK v2 (`@modelcontextprotocol/server`, `@modelcontextprotocol/hono`), not v1 and not `@hono/mcp`. Build the server per request from a factory. Put the Bearer check **before** body parsing. Use Host validation (`hostHeaderValidation`) only on `/mcp` instead of `createMcpHonoApp` over the whole app, so `/api/health` is not affected, and test it behind Render. Keep OAuth metadata off. Keep the default `legacy: 'stateless'` so older clients still work. Log ids and method names only (this format worked). Keep each tool result well under Claude Code's 50,000-character file threshold.
- T6: setup text per app. Claude Code: `claude mcp add --transport http <name> <url> --header "Authorization: Bearer <token>"`, prompt `/mcp__<name>__write_seo_for_order`. claude.ai: Add custom connector, Request headers `Authorization` = `Bearer <token>`, prompts from the **+** menu. A connector cannot be edited, so rotating a token means removing and adding the connector again. Warn that the first call after sleep can be slow.

**Cleanup (2026-12-16)**
- Spike code lived in commits `5d76879` and `c3f955a` on `spike/m2-t0-mcp`; the branch is deleted locally and on GitHub (recoverable only from a local reflog).
- The temporary Render service and the throwaway `SPIKE_TOKEN`: **the user deletes them** (steps given in the conversation); not yet confirmed.

### T1. Core schemas (TDD)
**Summary:** types live only in `packages/core`. Pure Zod schemas plus their tests; **no server, web or database change**. Branch `feat/m2-t1-core-schemas`, one PR. Zod is `^4.6.7` in core, the same major the MCP SDK v2 uses (`zod/v4`), so the tool schemas can be shared.

**Plan, simplified to the MVP (2026-12-16).** Files, test file first, each next to its source like the existing `api/*.test.ts`:

| # | File | Contents |
| --- | --- | --- |
| 1 | `models/seo-content.ts` | `seoContentSchema` = strict `{ productId, name, description, updatedAt }` (the two attributes). `seoWarningCodeSchema`: `contains_chinese`, `name_too_long`, `banned_word`, `bad_hashtags`, `missing_field`, `description_too_long` (warnings are computed, never stored). |
| 2 | `mcp/limits.ts` | Shared constants (D10): `MAX_SAVE_ITEMS = 10`, `MAX_NAME_CHARS = 120`, `MAX_DESCRIPTION_CHARS = 3000`, `MAX_RESULT_CHARS = 45000` (under Claude Code's 50,000-character file-save threshold from T0). |
| 3 | `mcp/tools.ts` | Input and output schemas of the four tools (below). |
| 4 | `api/mcp-token.ts` | Same pattern as `extension-token.ts`: `mcpTokenCreatedSchema` (full token once) and `mcpTokenInfoSchema` (`z.strictObject`, so a full token never rides along). |
| 5 | `api/seo.ts` | Web API: `updateSeoContentRequestSchema` (`name` and/or `description`, at least one; last write wins, no version). |
| 6 | `api/settings.ts` (edit) | Adds `shopInfoBlock` (string, max 1,000) as an **optional** field in request and response, so the existing server and web keep compiling; T2/T4 wire it. No name-limit setting (D7). `aiKey` fields stay until the D9 chore PR. |
| 7 | `api/responses.ts` (edit) | `orderDetailResponseSchema` gains optional `seo: Record<productId, SeoContent>`. |
| 8 | `api/users.ts` (edit) | User list item gains optional `hasMcpToken: boolean` so the manager sees who has a token (D8). |
| 9 | `index.ts` | Exports for all of the above. |

**Tool schemas (item 3).** Content problems are **warnings** (T3), not schema errors; the schema rejects only what is structurally wrong or oversized.
- `list_orders`: input `{ limit?: int 1-50, default 10 }`; output `{ orders: [{ orderId, paidAt, productCount, missingCount }] }`.
- `get_order_products`: input `{ orderId, onlyMissing?: boolean, default true }`; output `{ orderId, products: [{ productId, name, attributes[{ name, value }], variants: string[] }], truncated: boolean }`.
- `get_seo_guidelines`: input `{}`; output `{ text, nameMaxLength, descriptionMaxLength }`.
- `save_seo_content`: strict input `{ orderId, items: [{ productId, name, description }] (1 to 10), overwrite?: boolean, default false }`; output `{ results: [{ productId, status: saved | already_has_content | rejected, warnings[], reason? }] }`.
- A test asserts the tool names are exactly `list_orders`, `get_order_products`, `get_seo_guidelines`, `save_seo_content` (no delete; D4).

**Tests (TDD, written first, you approve them before any schema code):**
- SeoContent: accepts a valid item; rejects empty name, non-ISO date and extra keys such as `status`, `category`, `createdBy` (strict, MVP and D8).
- Save input: 10 items pass, 11 and 0 fail; name over 120 or description over 3,000 fails (120 and 3,000 pass); unknown field fails; `overwrite` defaults to false; Chinese text and a wrong hashtag count are **accepted** by the schema (they become warnings later).
- Get-products and list-orders: defaults applied; `limit` 0 and 51 fail; an attribute with an empty name is rejected; guidelines input accepts `{}`.
- Token: created response carries the token; info rejects a `token` key (same as the extension token test).
- Web API: update accepts name only or description only, rejects an empty object.
- Settings and responses: old payloads **without** the new fields still parse; `shopInfoBlock` over 1,000 characters is rejected.
- Exports: `index.ts` exposes every new schema (smoke import).

**Not in T1:** tables and migrations (T2), guideline text and checks (T3), service logic (T4), MCP server and routes (T5), UI (T6), Excel (T7), removing `aiKey` (D9 chore).

**Open point (default applied unless you object):**
1. (Settled by the user: name 120, description 3,000, D7.)
2. Last write wins when a person and the AI save the same product at once (no version column). OK for the MVP?

- **Done (2026-12-16):** tests first (failing), then code. Result: `pnpm test` 57 files / 435 tests pass, `pnpm lint`, `pnpm typecheck` (core, extension, server, web) and `pnpm build` pass; server and web needed no change. The user asked to proceed without a separate test-approval round; the PR is the review.
- **Differences from the plan above (what was actually built):**
  - `mcp/limits.ts` also holds `MAX_SHOP_INFO_CHARS = 1000` and two request-size guards, `MAX_INPUT_NAME_CHARS = 1000` and `MAX_INPUT_DESCRIPTION_CHARS = 20000`. The tool input only guards request size; the exact 120 / 3000 limits are checked per item in T3/T4 and come back as `rejected` with a reason, so one long text does not fail the whole call (fault tolerance). Stored content (`seoContentSchema`) and the web update request enforce 120 / 3000 directly.
  - New `seoContentViewSchema` (`api/seo.ts`) = content plus computed `warnings`; used by `orderDetailResponseSchema.seo` and by the new `updateSeoContentResponseSchema`, so the web gets warnings without importing server code.
  - `users.ts` exports `userListItemSchema` (user plus optional `hasMcpToken`).
  - `description_too_long` is a sixth warning code (description plus shop info block over 3,000).
- **Pending for later tasks:** the checks, services and tables that fill these schemas (T2-T5); the `seo`, `shopInfoBlock` and `hasMcpToken` fields are optional until the server serves them.

### T2. Database (TDD for the rules)
**Summary:** new tables `product_seo` (keyed by `productId`) and `mcp_tokens`; no change to `products`, so re-import cannot touch SEO content.
- `product_seo` columns: `productId`, `name`, `description`, `createdAt`, `updatedAt`. Nothing else (no status, category, keywords, author).
- `mcp_tokens`: same shape as extension tokens (hash only, `lastUsedAt`, `revokedAt`), one active token per user.
- Migrations run by hand with the migration role (as in `DEPLOY.md`).
- Repository rules, tested on an in-memory DB: saving without `overwrite` never replaces existing content; with `overwrite` it does; a second order with the same product finds the existing content (US-4.4); re-importing an order does not change `product_seo`; a revoked or disabled-user token fails.
- **Done (2026-12-16):** tests first (failing), then code. `pnpm test` 58 files / 455 tests, `pnpm lint`, `pnpm typecheck` and the core/server checks pass.
- **What was built:**
  - `db/schema.ts`: tables `product_seo` (no foreign key to `products`, so nothing in the import path can reach it) and `mcp_tokens` (separate from `extension_tokens`, so an MCP token never works for ingest and the other way round).
  - `db/seo-repository.ts`: `getContent`, `getContents` (several ids, absent ones omitted), `getCreatedAt`, `saveContent` (without `overwrite` it is one `INSERT ... ON CONFLICT DO NOTHING`, so two writers cannot both win; returns `saved` or `already_has_content`), `updateContent` (web edit, last write wins, only the given fields change).
  - `db/account-repository.ts`: `saveMcpToken`, `getMcpTokenInfo`, `findUserByMcpToken`, `revokeMcpToken`; disabling a user now also revokes the MCP token (re-enabling does not bring it back).
  - Migration `apps/server/drizzle/0001_exotic_dreadnoughts.sql`: only adds two tables and one foreign key, so old code keeps working.
- **Manual step (you):** run `db:migrate` with the migration role **before** merging, as in `DEPLOY.md` section 1.2.4. The app role already gets rights on new tables through the default privileges.
- **Not in T2 (on purpose):** length limits and the check that a product exists are the service's job (T4); the repository stores what it is given.

### T3. Guidelines and checks (TDD, pure functions)
**Summary:** everything that does not need the network or an AI. Plan updated after Research update 2. Files in `apps/server/src/seo/`; limits come from `packages/core/src/mcp/limits.ts`.
- **Core change first (test first):** add `MIN_NAME_CHARS = 20` and `MAX_PRIORITY_KEYWORDS_CHARS = 2000` to `limits.ts`; add `name_too_short`, `keyword_stuffing`, `bad_name_chars` to `seoWarningCodeSchema`; add `priorityKeywords` (optional, max 2,000) to the settings request and response. Existing tests are not edited; new cases are added.
- `seo/shop-info.ts`: `appendShopInfo(description, shopInfoBlock?)`: empty block returns the description unchanged; otherwise joins with one blank line; does not append twice if the description already contains the block. Never stored.
- `seo/checks.ts`: `checkSeoContent({ name, description }, shopInfoBlock?) -> { hard: code[], soft: code[] }` (D11). Text is normalised to NFC before counting; limits count spaces.
  - Hard: `missing_field`, `contains_chinese` (Han and CJK punctuation), `name_too_long`, `name_too_short`, `description_too_long` (description plus appended block over 3,000).
  - Soft: `banned_word` (one constant, whole-word, case and diacritic insensitive: `nhái`, `fake`, `hàng giả`, `best`, `số 1`, `số một`, `no.1`, `number 1`, `tốt nhất`, `rẻ nhất`; a shop choice, not a Shopee rule), `bad_hashtags` (`#word` count in the description, without the shop block, not 3-5), `keyword_stuffing`, `bad_name_chars`.
  - Each hard error also produces a precise `reason` sentence for the AI (counts and how much to cut), tested for the numbers.
- `seo/guidelines.ts`: `buildGuidelines({ shopInfoBlock?, priorityKeywords? })` returns `{ text, nameMaxLength, descriptionMaxLength }` (the T1 schema). Content:
  - Name formula: main product phrase first (the phrase a Vietnamese buyer types), then material or style, then audience or use, then common synonyms; each main keyword once; Vietnamese with diacritics, no abbreviations, no emoji or symbols, not all caps; name matches the specs; own brand only, with a short Vietnamese descriptor; read like a person wrote it; aim for about 60-120 characters (60 is our heuristic, not a Shopee rule).
  - Description template: 1-2 opening sentences with the main keyword and the use; bullets for highlights, specs, use or gift ideas; 3-5 relevant hashtags last; friendly, no "best" or "number 1"; the shop info block is added by the system and the AI must not write it; the remaining character budget (3,000 minus the block minus the separator) is stated.
  - Rules: never invent material, size or use; a short hint per product type (hair accessories, clothes, bags, home, toys, stationery, decor, electronics accessories); use the priority keywords when they fit; retry rule (fix a rejected item, at most 3 times, then report).
  - Honest line in the text: the AI applies rules and does not know real search volume.
  - Tested by checking that the required rules and numbers appear (120, 3,000, the budget changes with the block length, priority keywords included, the shop block is not written by the AI); the wording is tuned in T8, not locked.
- **Done (2026-12-16):** tests written first and seen failing, then code. The user asked to implement T3 without a separate test-approval round; the PR is the review. Results: `lint`, `typecheck` (core, extension, server, web) and `build` pass; `pnpm test` 63 files / 509 tests, all pass except the two old sign-in tests that exceed the 5 second default on a slow machine (see "Known issue" below). The new T3 tests all pass.
- **What was built, and differences from the plan above:**
  - Core: `MIN_NAME_CHARS`, `MAX_PRIORITY_KEYWORDS_CHARS` in `limits.ts`; three new warning codes; `SEO_HARD_ERROR_CODES` and `SEO_SOFT_WARNING_CODES` constants so the web can tell the two kinds apart; `priorityKeywords` in the settings request and response (optional). The old test "knows the six warning codes" is untouched and still passes (it only checks that those six are valid); the new codes are tested in `models/seo-warnings.test.ts`.
  - `checkSeoContent` returns `{ hard, soft }`, each a list of `{ code, message }` (the message is the precise sentence for the AI, in Vietnamese). Each code appears at most once.
  - Lengths use the UTF-16 length of the trimmed, NFC-composed text, the same unit as the schema's `.max()`, so a text that passes the check also passes the schema.
  - Hashtags are counted as distinct values (repeating one tag does not count as several) and only in the description, not in the shop block.
  - `keyword_stuffing` ignores words under 3 letters and a small stop list (`cho`, `và`, `của`, ...); the all-caps check needs at least 6 letters.
  - `appendShopInfo` also exports `SHOP_INFO_SEPARATOR_CHARS = 2`, used by the guideline for the character budget.
  - `buildGuidelines` never contains the shop block itself, and has no priority keywords section when the setting is empty.
- **Pending for later tasks:** the services that read `shopInfoBlock` and `priorityKeywords` from settings and pass them in (T4); Vietnamese labels for the warning codes in the web (T6); wording tuned in T8.
- **Known issue (not caused by T3):** `auth-service.test.ts` "limits one IP across many emails" and `app-security.test.ts` "with TRUST_PROXY ..." do many scrypt hashes and sit near the 5 second default. They took about 3 seconds on this machine earlier today and 5-6 seconds later, and failed on CI for PR #26 until it was re-run. A separate PR to raise their timeout needs the user's approval because it edits tests.

### T4. SEO service (tool logic, no MCP types)
**Summary:** plain functions the MCP tools and the web routes both call, in `services/seo-service.ts`.
- `getProductsNeedingSeo(orderId)`, `saveContent(orderId, items, overwrite)`, `updateContent(productId, patch)`, and `getSeoSettings` / `updateSeoSettings` for `shopInfoBlock` and `priorityKeywords` (D12).
- `saveContent` (AI path) per item: product must be in the order; hard errors from `checkSeoContent` make the item `rejected` with warnings and a precise reason and **nothing is written**; otherwise it is saved (skipped as `already_has_content` unless `overwrite`) and soft warnings are returned. A failing item does not stop the others (fault tolerance). Maximum 10 items.
- `updateContent` (web path, a person): saves even with warnings, last write wins, returns the content with its warnings.
- Tests use an in-memory DB: skips existing content, overwrites when asked, a hard-error item is not stored and does not replace existing content, a soft-warning item is stored and returned with its warnings, caps at 10, one bad item does not stop the rest, a product not in the order is rejected, a person can save a text that has warnings.
- **Completion criterion:** service tests green.
- **2026-12-18:** Added 12 cases in `apps/server/src/services/seo-service.test.ts` using masked fixtures and in-memory PGlite. The initial Vitest run stopped at the missing `./seo-service` import before running any cases. ESLint passed for the test file. Baseline checks for the SEO repository, SEO helpers and app passed (84 tests in 5 files).
- **Implementation:** The service returns one product per ID with distinct order variants and falls back to the line name for missing snapshots. It skips existing SEO by default, validates AI batches of 1–10, and reports hard errors or failed writes per item. Manual edits return warnings computed from the complete saved text. The existing settings service now persists the shop block and priority keywords. Guidelines include the remaining character budget and priority keywords.
- **Verification:** All 12 service tests passed without edits. Replaced `Map.groupBy` after typecheck flagged the ES2023 target. Final `pnpm lint`, `pnpm typecheck`, `pnpm test` (521 tests in 64 files) and `pnpm build` (CI example URL) passed locally.
- **Next:** T5 connects MCP tools and tokens, including the tool result size limit. The T0 Summary and manual Seller Center checks remain pending. Real-order acceptance is in T8.

### T5. MCP server, token and tools
**Summary:** transport and auth around T4; the only place that knows MCP.
- `mcp/server.ts`: registers the four tools and the prompt from T1 schemas; `routes/mcp.ts` mounts `/mcp` (stateless Streamable HTTP, SDK v2) with MCP-token middleware (Bearer checked before the body is read), per-token rate limit (D10) and no cookie auth (so the CSRF `Origin` rule is not bypassed; document why). `hostHeaderValidation` only on `/mcp`, OAuth metadata off, default `legacy: 'stateless'` (T0 Summary).
- `routes/mcp-token.ts`: create, info, revoke for the signed-in user; the manager can revoke any user's token.
- Logging records ids and tool names only, never product text or tokens (SECURITY.md).
- **Done (automatic part, 2026-12-20, below):** tests with the SDK's in-memory client: no or wrong token = 401; revoked or disabled user = 401; the tool list is exactly the four tools; existing content is not overwritten unless `overwrite`; oversize input rejected; logs contain no token or content. Plus a manual run from the Claude apps found in T0.

- **2026-12-20 (implemented, tests first):** 35 new tests (`mcp/server.test.ts`, `routes/mcp.test.ts`, `routes/mcp-token.test.ts`) failed for the right reason (missing code), then passed without edits to existing tests. Two of my own new tests had wrong assumptions and were corrected (a timestamp format, and a product with no snapshot is not replaced by `saveProducts`); no behaviour test was loosened.
- **Built:** `mcp/server.ts` (4 tools + prompt `write_seo_for_order`, built per request, results are one JSON text block checked against the T1 output schemas), `mcp/fit-result.ts` (cuts long attribute lists, then products, to stay under 45,000 characters and sets `truncated`), `routes/mcp.ts` (`/mcp` outside `/api`: logging, `hostHeaderValidation` for our host only, MCP bearer auth before the body, per-user rate limit 120 per minute, body read in a stream capped at 1 MiB, `createMcpHandler` stateless with default `legacy: 'stateless'`, no OAuth metadata), `middleware/rate-limit.ts`, `authenticateMcp`, `routes/mcp-token.ts` (`POST/GET/DELETE /api/me/mcp-token`, manager `DELETE /api/users/:id/mcp-token`), `listOrdersForSeo` in the SEO service, `AccountRepository.listUsersWithMcpToken` (the manager's user list now carries `hasMcpToken`; `listUsers` is unchanged because an older test compares its objects exactly). `AppDeps` gained `seo` and an optional `mcpRateLimit`; the test harness gives every person an MCP token. SDK v2: `@modelcontextprotocol/server` 2.5.0 and `@modelcontextprotocol/hono` 2.0.2 (runtime), `@modelcontextprotocol/client` 2.5.0 (tests only). `SECURITY.md` has the new "AI client endpoint" section.
- **Verification:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (67 files, 556 tests) and `pnpm build` passed locally.
- **Decisions taken here (tell me if you disagree):** the rate limit is per person and in memory (a restart resets it); tool results are text only, not `structuredContent`, so a result is not sent twice; a malformed user id on the manager revoke route gives 404, not 500.
- **Pending (the user):** the manual run from Claude Code, claude.ai and Claude Desktop against a deployed build (create a token, run the prompt on a real order), including the first call after Render sleeps. The T0 Summary approval and the Seller Center checks are still open.
- **Next:** T6 (web: token page and SEO edit UI). The D9 chore PR (remove the old AI code) can follow T5.

### T6. Web: token page and SEO edit UI
**Summary:** not TDD (UI), typecheck, build and a manual run.
- Settings: "Kết nối AI (MCP)": create or revoke my token (shown once), copy-paste setup steps for claude.ai custom connector, Claude Code and Claude Desktop (one short section per app, with the full header value including `Bearer` and the note that a connector's token cannot be edited, only removed and re-added), the one-line command to type in the AI client, and a warning not to share the token. Users page (manager): who has an active token, revoke button.
- Order detail "Nội dung SEO" section: a "Sao chép lệnh cho AI" button and a refresh (poll every few seconds while open) so content appears when the AI saves it. A card per product: image, original name, editable SEO name (live count vs max), editable SEO description (shop info block shown below it, read-only), warnings. Products with warnings first. **No approve or regenerate buttons**; regenerating means asking the AI again with overwrite.
- Settings: shop info block, and the priority keywords box (D12, with a hint on where to get keywords: Shopee search suggestions or a keyword tool).
- **Done:** typecheck and build pass; the user tries it in a browser.

- **2026-12-20 (implemented on `feat/m2-t6-web-seo`):**
  - **Server, tests first** (`routes/seo.test.ts`, 7 cases, 5 failed first): `GET /api/orders/:id` and the order PATCH answer now carry `seo` (stored content plus computed warnings, products without content absent); new `PATCH /api/products/:id/seo` (web session and our Origin only; extension and MCP tokens are refused; last write wins; 400 for an empty change, a text over 120 or 3,000 and unknown fields; 404 for an unknown product or one field alone for a product without content). Settings already saved the shop info block and priority keywords (T4); two tests now pin that a staff member cannot change them and that saving only the exchange rate keeps them.
  - **Web (no TDD, UI):** Settings has "Kết nối AI (MCP)" (create, replace or revoke my token; shown once with the URL, token, the `Bearer` header value and the ready `claude mcp add` line; steps for Claude Code, claude.ai and Claude Desktop; the sleeping-server note) and "Thông tin SEO của shop" (shop info block and priority keywords, manager edits, others read). The users page has a "Kết nối AI" column with a revoke button. The order page has "Nội dung SEO": a "Sao chép lệnh cho AI" button, a count of products with content, and one card per product (image, original name, editable name and description with live counts, the shop info block read-only, warnings in Vietnamese). Products with warnings come first, then empty ones. The order is refreshed every 5 seconds while the tab is visible; a card shows only what the person typed (a draft) over the saved content, so a refresh never wipes typing. There is no approve or regenerate button.
  - **Verification:** `pnpm lint`, `pnpm typecheck` and `pnpm build` pass; `pnpm test` 68 files, 563 tests. In the full run one old sign-in rate-limit test timed out at 5 s (the same flaky one that failed in CI); it passes when run alone, so it is not from this change.
  - **Pending (the user):** try it in a browser: create a token, check the setup text against the real menus of claude.ai and Claude Desktop (the menu names are written from the T0 notes), edit a product, and watch a card update after the AI saves.
  - **Next:** T7 (Excel sheet 3).

### T7. Excel sheet 3 (TDD)
**Summary:** replace the placeholder in `workbook-builder.ts`.
- Columns: product ID, 1688 link (`buildProductUrl`), SEO name, SEO description (shop info block appended). Text columns wrapped; description column wide.
- A product without content is still a row, with empty SEO cells highlighted, so the file is never silently missing products.
- Tests extend `workbook-builder.test.ts`: one row per distinct product, with and without content, empty state.
- **Done:** workbook tests green; opened in Excel by the user.

- **2026-12-20 (implemented on `feat/m2-t7-excel-sheet3`):**
  - **Decision (user, 2026-12-20):** the workbook has two sheets now ("Đơn" and "Raw"; the `SHEET.seo` placeholder named above no longer exists), so SEO does **not** get a third sheet. The two columns "Tên SEO" and "Mô tả SEO" are added at the end of the item table of the "Raw" sheet. PRD lines for the export and for "goods arrive" were updated to match.
  - **Built:** SEO content goes on the **first line of each product** (a product with several variants has several lines; the later lines stay empty so a copy to Shopee does not duplicate it). The description is shown with the shop info block appended (`appendShopInfo`, not repeated when the text already holds it). A product without content keeps its row, with the two SEO cells filled with a light colour. The columns wrap text; the description column is 70 wide. The export route now reads the order with its SEO content and passes the shop info block.
  - **Tests, written first (6 of the new cases failed before the code):** `excel/workbook-builder.test.ts` has a new "SEO columns on the order sheet" group (first line only, later lines empty, shop info block appended once, empty highlighted cell for a product without content, all highlighted when the order has none, wrap and width) and `routes/seo.test.ts` checks the real export route. **One existing test was changed with the user's approval:** "has no cost, SEO or parameter columns" now expects the 11 item columns plus the two SEO columns, because that exact-list assertion forbade the feature itself; its title was changed to match. No other test was touched.
  - **Verification:** `pnpm lint`, `pnpm typecheck` and `pnpm build` pass; `pnpm test` 68 files, 570 tests. In the full run the old sign-in rate-limit test timed out at 5 s (flaky, passes alone, unrelated).
  - **Accepted:** the user asked on 2026-12-20 to mark T7 done. Opening the file in Excel and Google Sheets is part of the T8 guide (section 5), where the SEO columns are checked on a real order. The row height of the sheet is fixed at 21px by design, so the full text is in the cell but not fully visible.
  - **Next:** T8 (real-order acceptance and prompt tuning) with the staff; follow `M2-T8-GUIDE.md`.

### T8. Real-order acceptance and prompt tuning
**Guide:** the runbook for the staff (setup, run, quality checklist, protection and permission checks, Excel check, report template, keyword comparison) is `M2-T8-GUIDE.md`.

**Summary:** same as M1's T12; this is where the guideline wording is decided, with the AI clients the staff really use.
- Two or three staff set up a token, run the command on a real order (ideally the 50-product one), read the output, and report what is wrong (tone, invented specs, thin descriptions, name structure, a client that loses context on 50 products). Claude adjusts the guideline constants; each adjustment is a small commit.
- Check: no invented specs, no Chinese left, names within the limit, how many calls and how long a 50-product order takes (record in docs). Fill the priority keywords (D12) from Shopee search suggestions and compare the result with and without them. Check against Seller Center: name min and max, description min and max, hashtag support, special characters in the name (Research update 2, items marked "verify"). The AI cannot know real search volume, only apply SEO rules.
- **Done when:** all products of a real order have name and description and sheet 3 is correct in Excel. Then mark M2 done in `PLAN.md` and `CLAUDE.md`.

**State (2026-12-21):** the user ran the T8 acceptance following the guide and reported the result is quite good. No guideline change was requested.
- **Not recorded yet (the user did not give numbers):** number of calls and time for a 50-product order, the with/without priority keywords comparison, the Seller Center limit checks, and which AI clients were tried. Add them here when known.
- **Pending the user's confirmation:** that M2 is fully accepted. Until then M2 is not marked done in `PLAN.md`; the T5 manual run from the Claude apps and the T6 browser check are covered by this run only if the user says so.
- **Next:** the user confirms acceptance (and any numbers); then mark M2 done in `PLAN.md` and `CLAUDE.md`. Open follow-ups: wake-up measurements, branch protection on `main`, vendor terms/D14.

## Security notes (add to `SECURITY.md` in T5)
- The MCP token is a credential: hashed at rest, shown once, revocable, never logged, not sent anywhere except `/mcp`.
- Tool results contain text copied from 1688 (product names, attributes). It is **untrusted data** and can contain instructions aimed at the AI (prompt injection). The blast radius is limited by design: tools can only read products and save the SEO name and description, never delete, change settings or reach other systems; every saved text is checked by code, and a person reads it in the web app or Excel before pasting anything into Shopee (nothing is published automatically).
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
| An AI app cannot send a Bearer header, or advertising OAuth makes an app ignore the header | T0 tests both on claude.ai and Claude Code first; OAuth is tier 2 behind the same middleware; the local stdio package is the other fallback |
| Free Render sleeping makes the first MCP call fail or time out | Stateless server, T0 measures; tell staff to open the web app first or retry; paid plan is the D14 option from M4 |
| Content quality varies by client and by how the staff phrase the request | The MCP prompt gives one standard command; guidelines and automatic checks are the same for everyone; a person reads the result before using it |
| Prompt injection through 1688 text | Least-privilege tools (no delete, no settings), automatic checks, a person reads the result and nothing is published automatically (see Security notes) |
| A long chat loses context on 50 products | Batches of 3-5 in the MCP prompt, max 10 per save call; T8 records what works |
| Thin descriptions because only specs are available | Accepted in the PRD; tune guidelines in T8; if still poor, a later phase adds sources |
| The tool cannot promise a Shopee ranking (price, reviews and sales decide too; keyword data is outside the AI) | Say so in the docs and the guideline; priority keywords (D12) bring real search data; T8 compares with and without |
| The AI loops without end on a failing item | Hard errors are only what Shopee refuses; the guideline caps retries at 3 and tells it to report; soft rules never block (D11) |
| AI invents specs | Guidelines forbid it; the attribute table is the only fact source; a person reads the content before using it |
