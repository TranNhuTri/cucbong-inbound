# Cục Bông Inbound — Project Structure (v0.1)

Dec 10, 2026 · Source: 03-ARCHITECTURE.md, ADR-010, ADR-011 · Companion: PRD.md

Cục Bông Inbound is the internal purchasing tool of the Cục Bông shop. It pulls paid 1688 orders, produces an Excel file for goods checking and landed-cost calculation, translates order data into Vietnamese, and generates Shopee SEO listings with AI. It is a TypeScript monorepo (pnpm workspaces) with 3 apps and 1 shared package.

## 1. Principles

1. **Thin extension.** The extension only collects and sends **raw data** (order API JSON response, snapshot API JSON response) to the server. It never parses. The only logic it has is a URL allowlist and a success check on captured responses (`lib/capture-filter.ts`).
2. **Server is the hub.** It stores raw payloads, parses them, calls AI, builds Excel, holds the AI API key, and serves the web SPA on the same localhost port.
3. **One contract.** All data types and API schemas live in `packages/core` (Zod). Apps only import from it.

Why raw-first: when 1688 changes its order API or snapshot page, only the server parser changes, stored raw payloads can be re-parsed without reopening 1688, and parsers are tested against fixtures.

## 2. Tech stack

| Area | Choice | Notes |
| --- | --- | --- |
| Language / runtime | TypeScript, Node.js current LTS | |
| Monorepo | pnpm workspaces | |
| Extension | WXT (Manifest V3) | Chrome + Chromium browsers (Edge, Cốc Cốc, Brave) |
| Backend | Hono on Node (`@hono/node-server`) | Portable to Cloudflare Workers / Vercel later |
| Storage | SQLite via Drizzle ORM + `@libsql/client` | Local file now; Turso or D1 later |
| Contract / validation | Zod | Shared by extension, server, web, AI output |
| Web UI | React + Vite SPA, TanStack Query, shadcn/ui + Tailwind | |
| AI layer | Vercel AI SDK (`ai`) + provider packages | Provider-agnostic; structured output via Zod; token usage logged |
| Excel | ExcelJS | Formulas, yellow input cells, images. Fallback: `@cj-tech-master/excelts` |
| Tests | Vitest | Fixtures from real samples (05-SAMPLES) |

AI provider/model is not chosen yet (decided after prompt testing).

## 3. Repository layout

```
cucbong-inbound/
├─ packages/
│  └─ core/                 # Shared Zod schemas + contracts
│     └─ src/
│        ├─ models/         # Order, OrderLine, Product, SeoContent
│        ├─ api/            # Server request/response schemas (ingest, health, …)
│        └─ index.ts
├─ apps/
│  ├─ extension/            # WXT, Chrome MV3
│  │  ├─ entrypoints/
│  │  │  ├─ hook.content.ts         # MAIN world: wraps fetch/XHR, captures wanted API responses (P0, done)
│  │  │  ├─ order.content.ts        # isolated world: keeps entries, answers popup; later "Get this order" button, progress (the snapshot loop itself lives in the background worker)
│  │  │  ├─ background.ts           # (planned) send queue, connection badge
│  │  │  └─ popup/                  # P0: list + download JSON; later status, pairing token input
│  │  └─ lib/               # messages.ts, capture-filter.ts, network-observer.ts, capture-store.ts, capture-export.ts, snapshot-{config,targets,queue,runner,storage}.ts, captcha-detector.ts (P0); later server client
│  ├─ server/               # Hono on Node
│  │  ├─ src/
│  │  │  ├─ routes/         # ingest, orders, products, settings, export
│  │  │  ├─ parsers/1688/   # raw JSON/HTML → core models (ONLY place that knows 1688 formats)
│  │  │  ├─ db/             # Drizzle schema, migrations, repositories
│  │  │  ├─ ai/             # translateOrder(), writeSeo(), default prompts
│  │  │  ├─ excel/          # 4-sheet workbook builder
│  │  │  └─ index.ts
│  │  └─ test/fixtures/     # copied from 05-SAMPLES (personal data masked)
│  └─ web/                  # React + Vite SPA
│     └─ src/
│        ├─ pages/          # Orders, OrderDetail, SeoReview, Settings
│        ├─ components/
│        └─ api/            # server client (TanStack Query)
├─ data/                    # app.db (SQLite), gitignored
├─ docs/                    # product/, engineering/, plan/ (see docs/README.md)
├─ package.json             # root scripts: dev, start, test, build
└─ pnpm-workspace.yaml
```

## 4. Responsibilities

Each part depends only on `core`. Extension and web never import each other.

| Part | Does | Does not | Key libraries | Related stories |
| --- | --- | --- | --- | --- |
| `packages/core` | Data types, Zod schemas, API contracts | No I/O logic | zod | All |
| `apps/extension` | Capture order API response, open snapshot tabs sequentially and capture their responses, detect captcha, offline send queue, status badge | No parsing, no AI key, never calls 1688 internal APIs itself | wxt | US-1.1, US-4.1, US-6.3 |
| `apps/server` | Receive and store raw, parse, dedupe orders, translate, write SEO, build Excel, serve SPA | No access to 1688 (except downloading product images from the CDN for Excel) | hono, drizzle-orm, @libsql/client, ai, exceljs | US-1.2–1.4, E2, E3, US-4.2–4.6, E5, US-6.1–6.2 |
| `apps/web` | Order list, preview, SEO review/edit/approve, settings, export button | Never calls AI or 1688 directly | react, vite, @tanstack/react-query, shadcn/ui | US-1.4, US-4.3, E5, E6 |

## 5. Data flow

```
1688 page (logged in) ──passive read──▶ Extension ──raw JSON/HTML + token──▶ Server ──▶ SQLite
                                                                              │  ▲
                                                               translate, SEO │  │ HTTP (same origin)
                                                                              ▼  │
                                                                     AI provider  Web app ──download──▶ .xlsx (4 sheets)
```

1. User opens a 1688 order detail page; the MAIN-world content script captures the order API response the page itself requests (ADR-002).
2. User clicks "Get this order"; the extension sends the raw JSON to `POST /api/ingest`.
3. For each order line the extension builds the snapshot link from `orderEntries[].id` and opens it in a real tab, one at a time, with a configurable delay (default 2–3 s). The snapshot page is client-rendered and calls the mtop snapshot API itself; the MAIN-world hook captures that response. Stops on captcha. Each raw response is sent as soon as captured. The server never fetches snapshot HTML (it would be an empty shell).
4. The server stores raw payloads, parses them into core models, and dedupes by 1688 order ID / product ID.
5. In the web app the user reviews, runs translation and SEO generation, approves content, and exports Excel.

## 6. Conventions

| Topic | Convention |
| --- | --- |
| Root scripts | `pnpm dev` (server + web with HMR; extension builds to `apps/extension/.output`, load unpacked) · `pnpm start` (one Node process serves API + SPA) · `pnpm test` · `pnpm build` |
| Local port | One port for API + SPA, e.g. `5688` (assumption, configurable via `.env`) |
| Extension ↔ server | `host_permissions` for `http://localhost:<port>/*`; every ingest request carries a pairing token generated by the server and pasted once into the extension popup |
| Config | `.env` in `apps/server` (port, DB path). AI API key and pairing token stored in the `settings` table, masked in UI, never committed |
| Naming | Files `kebab-case.ts`; React components `PascalCase.tsx`; model fields in English (`orderId`, `unitPrice`); UI labels in Vietnamese |
| Tests | Co-located `*.test.ts`; parser tests use fixtures in `apps/server/test/fixtures` |
| Gitignore | `data/`, `.env`, `.output/`, `node_modules/`, unmasked fixtures |
| Dependencies | `extension` → `core`; `web` → `core`; `server` → `core`; never the reverse |

## 7. Hard constraints (from ADR-009)

- Never store the 1688 password, never auto-login.
- Never call 1688 internal APIs directly; only read responses the page itself requested.
- Never add to cart, order or pay automatically.
- Snapshots: only for the order being viewed, sequential, with delay, stop on captcha. No bulk scraping.

## 8. Open points (to confirm during the P0 spike)

- [x] Snapshot pages are client-rendered (mtop), so fetching HTML from the content script or server does not work; open real tabs and capture with the hook (see `P0-FINDINGS.md`).
- [x] Where the snapshot tab loop runs: **background service worker** (decided Dec 11, 2026). Queue persisted in `chrome.storage` (worker is killed when idle), one tab at a time, content script/hook only reports the result per entry. Server and offscreen document rejected (see `P0-SPIKE.md` T4). Tested in real Chrome Dec 11, 2026: random 2–4.5 s delay, no captcha seen on snapshot pages; captcha pauses the loop and the user solves it by hand.
- [ ] Extension entrypoint match patterns: currently broad `*://*.1688.com/*`; narrow after capturing 3–5 orders and the snapshot page URL.
- [ ] Hook-captured response formats: order API has a Chinese original and a 1688 machine-translated Vietnamese copy; the parser prefers the Chinese one.
- [ ] Default prompts live in `server/src/ai/`; user-edited prompts (US-4.5) stored in the DB.
- [ ] Keep `apps/web` separate from `apps/server` (proposed: separate; server serves the built SPA).
