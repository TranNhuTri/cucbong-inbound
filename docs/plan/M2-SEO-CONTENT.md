# M2 detail: SEO content through an MCP server

Parent: `PLAN.md`. Scope: E4 (US-4.2, 4.3, 4.4; US-4.5 see D5) and Excel sheet 3.
**Done when:** a 50-product order has all content approved and exported in sheet 3.
Out of M2: US-4.6 (dropped), US-4.7 (extension saves product pages), glossary US-2.3, translation of order info, Shopee bulk-upload template (phase 2).

**Plan written 2026-12-15 (replaces the earlier "server calls the AI API" plan). Only the T0 spike is done; T1 is planned in detail. Decisions D1-D10 below wait for the user. MCP research update of 2026-12-16 is in its own section below; it changes the SDK choice and raises open question O1 (shared credential on claude.ai).**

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
| T0 Spike: MCP over HTTP from real AI apps | Done 2026-12-16, **Summary waiting for user approval** (some measurements not recorded, see Summary) |
| T1 Core schemas | Planned in detail 2026-12-16; tests not written yet (waits for the user to confirm D1-D10 and the T1 plan) |
| T2 Database | Not started |
| T3 Guidelines and checks | Not started |
| T4 SEO service (tool logic) | Not started |
| T5 MCP server, token and tools | Not started |
| T6 Web: token page and review UI | Not started |
| T7 Excel sheet 3 | Not started |
| T8 Real-order acceptance and prompt tuning | Not started |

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

## Decisions to confirm before T1 (proposed answers)
| # | Question | Proposal |
| --- | --- | --- |
| D1 | Category (stationery / hair accessories / gifts): who decides? | The staff member sets it per product in the web app (with "set for all" and a default of the last one used). The tools return an error "category not set" instead of letting the AI guess. |
| D2 | Where does the MCP server run? | **Remote**: Streamable HTTP endpoint `/mcp` in the existing Hono app on Render, **stateless** (no MCP sessions, so a sleeping free instance and restarts do not break clients). Alternative: a small local stdio package that calls our REST API (no OAuth issue, but needs Node on every machine). T0 decides after a real test. **T0 result (2026-12-16):** remote and stateless works with SDK v2 on Hono 5 and was accepted by Claude Code, claude.ai and Claude Desktop in the user's manual test; provisional go, waiting for the user to approve the T0 Summary. |
| D3 | Authentication, and which AI apps are supported | **Decided (user, 2026-12-16): staff use Anthropic's Claude apps (claude.ai custom connector, Claude Desktop, Claude Code); research says all three accept a custom Bearer header, so M2 builds Bearer only.** Any other app that can send a custom header works at no extra cost but is not a target. **Bearer token** per user: shown once, stored as a SHA-256 hash, revocable, dies with a disabled user, sent as `Authorization: Bearer ...`. Vendor docs say claude.ai connectors have a "Request headers" field (the user types the full value, including the word `Bearer`) and Claude Code takes `--header`; **T0 must confirm both**. **OAuth is not part of M2**; it stays a fallback only if T0 shows one of the three apps cannot send the header, and would then sit behind the same token middleware so tools and permissions stay the same. The first version does **not** advertise OAuth metadata, because a report says Claude Code may then ignore the configured header (T0 checks this). **Update 2026-12-16:** the Claude Code docs summary says a configured `Authorization` header is kept, and claude.ai request headers are **one shared credential per connector** (org-wide on Team and Enterprise), so per-user tokens need OAuth there; see open question O1 in "Research update". **T0 result (2026-12-16):** the Bearer header worked from the three Claude apps in the user's manual test, and Claude Code kept using it; provisional go for Bearer only, OAuth stays out of M2. Whether OAuth discovery makes an app ignore the header was **not recorded**. O1 stays open. |
| D4 | Least privilege: which tools exist? | Read: `list_orders`, `get_order_products`, `get_seo_guidelines`. Write: `save_seo_drafts`. **No approve, unapprove, delete, user or settings tools.** Approval is human-only in the web app. Details in T5. |
| D5 | Editable prompts per category (US-4.5) | Default guidelines per category are code constants served by `get_seo_guidelines` (tuned in T8). Editing them in Settings moves to M3. The shop info block (returns, colour note) **is** editable in M2 because the description ends with it, and code appends it, not the AI. |
| D6 | Regenerate a draft | No history. `save_seo_drafts` replaces a **draft** only; an approved product is skipped and reported as `approved_skipped`; a human must "Unapprove" first. |
| D7 | Max product-name length | Setting `seoNameMaxLength`, default 120; **the user verifies Shopee's current limit in Seller Center**. The check only warns, never cuts. |
| D8 | Who may use MCP? | Any active user (manager or staff) with their own token. The manager sees in the users page which users have an active MCP token and can revoke it. **Decided (user, 2026-12-16): drafts do not record who or which client created them** (no `createdBy`, no `client`), so O1 no longer blocks anything. The token still identifies a user for access and revocation only. |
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

**Detailed plan (2026-12-16).** Files, in the order I will write them (test file first, each next to its source like the existing `api/*.test.ts`):

| # | File | Contents |
| --- | --- | --- |
| 1 | `models/seo-category.ts` | `SEO_CATEGORIES = ["stationery", "hair_accessories", "gifts"]`, `seoCategorySchema`, type `SeoCategory`. |
| 2 | `models/seo-content.ts` | `seoStatusSchema` (`draft` or `approved`); `seoWarningCodeSchema` (`contains_chinese`, `name_too_long`, `banned_word`, `bad_hashtags`, `missing_field`); `seoContentSchema` = `{ productId, name, description, keywords[], variantNames[{ original, vi }], category: SeoCategory or null, status, warnings[], version (int >= 1), approvedAt or null, createdAt, updatedAt }`. `description` is the **assembled** text (opening, bullets, hashtags, shop block). **No `createdBy` or `client` (D8).** |
| 3 | `mcp/limits.ts` | Constants shared by schemas, service and tests (D10): `MAX_SAVE_ITEMS = 10`, `MAX_NAME_CHARS`, `MAX_OPENING_CHARS`, `MAX_BULLET_CHARS`, `MAX_BULLETS`, `MAX_HASHTAGS`, `MAX_KEYWORDS`, `MAX_VARIANTS`, `MAX_RESULT_CHARS = 45000` (under Claude Code's 50,000-character file-save threshold, T0). |
| 4 | `mcp/tools.ts` | Input and output schemas of the four tools (below). |
| 5 | `api/mcp-token.ts` | Same pattern as `extension-token.ts`: `mcpTokenCreatedSchema` (full token once) and `mcpTokenInfoSchema` (`z.strictObject`, so a full token can never ride along). |
| 6 | `api/seo.ts` | Web API: `updateSeoContentRequestSchema` (partial `name`, `description`, `keywords`, `variantNames`, `category`, plus `expectedVersion`), `setCategoryRequestSchema` (`category`, `productIds[]`, used for "set for all"), `approveSeoRequestSchema` (`productIds[]`, min 1, used for single and bulk approve), `unapproveSeoRequestSchema`, `seoActionResponseSchema` (updated items). |
| 7 | `api/settings.ts` (edit) | Adds `seoNameMaxLength` (int 20-500, default 120) and `shopInfoBlock` (string, max length) as **optional** fields in the request and the response. Optional now so the existing server and web keep compiling; T2/T4 wire and tighten them. The existing `aiKey` fields stay until the D9 chore PR. |
| 8 | `api/responses.ts` (edit) | `orderDetailResponseSchema` gains optional `seo: Record<productId, SeoContent>` (optional for the same reason). |
| 9 | `api/users.ts` (edit) | The user list item gains `hasMcpToken: boolean` (optional until T5) so the manager sees who has a token (D8). |
| 10 | `index.ts` | Exports for all of the above. |

**Tool schemas (item 4).** Content problems are **warnings**, not schema errors (T3 owns them); the schema only rejects what is structurally wrong or oversized.
- `list_orders`: input `{ limit?: int 1-50, default 10 }`; output `{ orders: [{ orderId, paidAt, productCount, missingCount }] }`. No contact data.
- `get_order_products`: input `{ orderId, onlyMissing?: boolean, default true }`; output `{ orderId, products: [{ productId, name, attributes[{ name, value }], variants[{ original, vi? }], category: SeoCategory or null }], truncated: boolean }`. `category: null` means "not set": the prompt tells the AI to skip it and ask the human (D1). `truncated` plus a note covers D10's cut lists.
- `get_seo_guidelines`: input `{ category: SeoCategory }`; output `{ category, text, nameMaxLength }`. The shop info block is **not** in the text.
- `save_seo_drafts`: input `{ orderId, items: [{ productId, name, opening, bullets[], hashtags[], keywords[], variantNames[{ original, vi }] }] }` with `items` 1 to 10 and every field capped by `limits.ts`; output `{ results: [{ productId, status: saved | approved_skipped | rejected, warnings[], reason? }] }`. `.strict()` on inputs so unknown fields (for example an attempt to pass `status: approved`) are refused.
- A helper test asserts the four tool names are exactly `list_orders`, `get_order_products`, `get_seo_guidelines`, `save_seo_drafts` (no approve, no delete; D4).

**Tests (TDD, written first, you approve them before any schema code).** One `*.test.ts` per file, in the style of `extension-token.test.ts`:
- Category: accepts the three values, rejects others and empty.
- SeoContent: accepts a valid draft and a valid approved item; rejects a bad status, an unknown warning code, version 0, a non-ISO date; **the object is strict, so extra keys such as `createdBy` or `client` are rejected** (D8).
- Limits and save input: 10 items pass, 11 fail, 0 fail; name, opening and bullet over the cap fail; unknown field `status` fails; Chinese text is **accepted** by the schema (it becomes a warning later); hashtags 2 or 6 are accepted (warning later).
- Get-products and list-orders: defaults applied; `limit` 0 and 51 fail; `category: null` accepted; an attribute with an empty name is rejected.
- Token: created response carries the token; info rejects a `token` key (same as the extension token test).
- Web API: partial update accepts one field, rejects an empty object and a missing `expectedVersion`; `approve` rejects an empty `productIds`; `category` must be one of the three.
- Settings and responses: old payloads **without** the new fields still parse (backward compatibility); `seoNameMaxLength` rejects 5 and 501.
- Exports: `index.ts` exposes every new schema (a smoke import test).

**Not in T1:** database tables and migrations (T2), guideline text and checks (T3), service logic (T4), MCP server and routes (T5), UI (T6), Excel (T7), removing `aiKey` (D9 chore).

**Open points for you (answer before I write the tests):**
1. Optimistic locking: SeoContent has `version` and the web update needs `expectedVersion`, like order inputs, because the AI can save a draft while a person is editing. Alternative: last write wins. Proposal: keep `version`.
2. `category: null` in `get_order_products` instead of an error, so one uncategorised product does not fail a whole batch (D1). Proposal: keep.
3. Hard caps in `limits.ts` (numbers are proposals: name 300, opening 1,000, bullet 300 x up to 10, hashtags up to 10, keywords up to 30, variants up to 100). They are generous on purpose; Shopee's real limit (D7) is only a warning.
4. D1-D10 other proposals are assumed accepted unless you say otherwise.

- **Done:** schemas and tests approved by the user (tests first, then code); `pnpm --filter @cucbong/core test` and `typecheck` pass; the server and web still typecheck unchanged.

### T2. Database (TDD for the rules)
**Summary:** new tables `product_seo` (keyed by `productId`) and `mcp_tokens`; no change to `products`, so re-import cannot touch SEO content.
- `product_seo` columns: content fields (keywords and variant names as JSON), `category`, `status`, `warningsJson`, `version`, `approvedAt`, timestamps. No `createdBy` or `client` (D8).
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
- `getProductsNeedingSeo(orderId)`, `saveDrafts(orderId, items)`, `approve`, `unapprove`, `updateContent`, `setCategory`.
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
- Settings: "Kết nối AI (MCP)": create or revoke my token (shown once), copy-paste setup steps for each supported AI app (at least claude.ai custom connector, Claude Code and Claude Desktop, plus any app T0 proves works; one short section per app, with the full header value including `Bearer`), the one-line command to type in the AI client, and a warning not to share the token. Users page (manager): shows who has an active token, revoke button.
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
| An AI app cannot send a Bearer header, or advertising OAuth makes an app ignore the header | T0 tests both on claude.ai and Claude Code first; OAuth is tier 2 behind the same middleware; the local stdio package is the other fallback |
| Free Render sleeping makes the first MCP call fail or time out | Stateless server, T0 measures; tell staff to open the web app first or retry; paid plan is the D14 option from M4 |
| Content quality varies by client and by how the staff phrase the request | The MCP prompt gives one standard command; guidelines and automatic checks are the same for everyone; human approval stays |
| Prompt injection through 1688 text | Least-privilege tools, no approve tool, checks and human review (see Security notes) |
| A long chat loses context on 50 products | Batches of 3-5 in the MCP prompt, max 10 per save call; T8 records what works |
| Thin descriptions because only specs are available | Accepted in the PRD; tune guidelines in T8; if still poor, a later phase adds sources |
| AI invents specs | Guidelines forbid it; every product needs manual approval; the attribute table is the only fact source |
