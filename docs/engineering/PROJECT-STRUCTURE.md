# Cục Bông Inbound — Project Structure (v0.1)

Updated Dec 14, 2026 · Companion: PRD.md

> **M4 in progress (plan: `docs/plan/M4-MULTI-USER-DEPLOY.md`).** Target: one hosted shop workspace on Render + Neon Postgres, invite-only accounts, per-user extension tokens, images downloaded by the extension. Lines marked *(until M4)* describe the code as it is today and change in T2-T6.

Cục Bông Inbound is the internal purchasing tool of the Cục Bông shop. It pulls paid 1688 orders, produces an Excel file for goods checking and landed-cost calculation, translates order data into Vietnamese, and generates Shopee SEO listings with AI. It is a TypeScript monorepo (pnpm workspaces) with 3 apps and 1 shared package.

## 1. Principles

1. **Thin extension.** The extension only collects and sends **raw data** (order API JSON response, snapshot API JSON response) to the server. It never parses. The only logic it has is a URL allowlist and a success check on captured responses (`lib/capture/capture-filter.ts`).
2. **Server is the hub.** It stores raw payloads, parses them, calls AI, builds Excel, holds the AI API key, and serves the web SPA from the same origin: *(until M4)* a localhost port; **(M4)** one Render web service for API and SPA, signed-in users only.
3. **One contract.** All data types and API schemas live in `packages/core` (Zod). Apps only import from it.

Why raw-first: when 1688 changes its order API or snapshot page, only the server parser changes, stored raw payloads can be re-parsed without reopening 1688, and parsers are tested against fixtures.

## 2. Tech stack

| Area | Choice | Notes |
| --- | --- | --- |
| Language / runtime | TypeScript, Node.js current LTS | |
| Monorepo | pnpm workspaces | |
| Extension | WXT (Manifest V3) | Chrome + Chromium browsers (Edge, Cốc Cốc, Brave) |
| Backend | Hono on Node (`@hono/node-server`) | Portable to Cloudflare Workers / Vercel later |
| Storage | Neon Postgres via Drizzle `pg-core` and the `pg` driver; PGlite (Postgres in Node) for tests; local development uses Postgres 16 in Docker (`docker-compose.yml`, `pnpm db:up`, roles `cucbong_migrate` and `cucbong_app` like production), or PGlite when `DATABASE_URL` is empty | Neon has no local file, Render has no persistent disk. No DB backup in M4 (D13). Production never migrates at start: `pnpm --filter @cucbong/server db:migrate` runs with the migration role |
| Contract / validation | Zod | Shared by extension, server, web, AI output |
| Web UI | React + Vite SPA, TanStack Query, shadcn/ui + Tailwind | |
| AI layer | Vercel AI SDK (`ai`) + provider packages | Provider-agnostic; structured output via Zod; token usage logged |
| Excel | ExcelJS | Formulas, yellow input cells, images. Fallback: `@cj-tech-master/excelts` |
| Tests | Vitest | Fixtures: masked copies of real captures |

AI provider/model is not chosen yet (decided after prompt testing).

## 3. Repository layout

```
cucbong-inbound/
├─ packages/
│  └─ core/                 # Shared Zod schemas + contracts
│     └─ src/
│        ├─ models/         # money, order (Order, OrderLine), product; SeoContent comes in M2
│        ├─ api/            # ingest, ingest-response, responses (health, order list/detail, meta), settings, auth, users, extension-token, snapshot-lock, errors, image-plan
│        ├─ cost/           # calculateLandedCost (pure; the Excel formulas mirror it)
│        └─ index.ts        # public exports of core
├─ apps/
│  ├─ extension/            # WXT, Chrome MV3
│  │  ├─ entrypoints/
│  │  │  ├─ hook.content.ts         # MAIN world: wraps fetch/XHR, captures wanted API responses (P0, done)
│  │  │  ├─ order.content.ts        # isolated world: keeps entries, answers popup (the snapshot loop itself lives in the background worker)
│  │  │  ├─ background.ts           # snapshot loop wiring; sends each captured snapshot to the server
│  │  │  └─ popup/                  # captured list, server URL + pairing token, send order, snapshot loop controls, unsent retry
│  │  └─ lib/
│  │     ├─ messages.ts        # message types between popup, content scripts and worker
│  │     ├─ capture/           # capture-filter, network-observer, capture-store, capture-export
│  │     ├─ snapshot/          # snapshot-{config,targets,queue,runner,storage}, captcha-detector
│  │     └─ server/            # server-client (localhost API), server-settings, unsent-queue
│  ├─ server/               # Hono on Node
│  │  ├─ src/
│  │  │  ├─ config.ts       # reads .env (port, DATABASE_URL: postgres:// URL or a PGlite folder)
│  │  │  ├─ index.ts        # starts the server on 127.0.0.1
│  │  │  ├─ app.ts          # builds the Hono app (no listening), origin guard, serves the web build
│  │  │  ├─ routes/         # auth, users, extension-token, ingest, orders (list, detail, patch, export, image-plan), settings, snapshot-lock: wiring only
│  │  │  ├─ middleware/     # security headers, Origin check, authenticate / requireManager, request log
│  │  │  ├─ auth/           # scrypt passwords, random tokens and their SHA-256 hashes
│  │  │  ├─ scripts/        # create-manager (first account)
│  │  │  ├─ services/       # use cases: ingest, order detail, settings, sign-in and invite links, user rules (translate stays unwired, D4)
│  │  │  ├─ parsers/1688/   # raw JSON → core models: order-parser, snapshot-parser, product-merge, links, order-totals (ONLY place that knows 1688 formats)
│  │  │  ├─ db/             # Drizzle schema, database (opens + migrates), repository
│  │  │  ├─ ai/             # Translator port + Vercel AI SDK adapter; (M2) SEO writer, default prompts
│  │  │  └─ excel/          # workbook-builder (2 sheets), main-sheet
│  │  ├─ drizzle/           # generated SQL migrations, committed
│  │  └─ test/
│  │     ├─ helpers/        # fixtures.ts: fixture loader for tests
│  │     └─ fixtures/
│  │        ├─ 1688/        # masked mock fixtures + *.expected.json, committed
│  │        └─ raw/         # real captures, gitignored, never read by Claude
│  └─ web/                  # React + Vite SPA
│     └─ src/
│        ├─ pages/          # Orders, OrderDetail, Users, Settings; SeoReview in M2
│        ├─ auth/           # AuthGate (session, 401 handling), SignInPage, InvitePage (token after #)
│        ├─ orders/         # save-queue: one autosave at a time, with the latest version
│        ├─ api/            # client.ts: server client, answers checked with core schemas
│        ├─ strings.ts      # all Vietnamese UI text
│        └─ main.tsx, App.tsx, format.ts, styles.css
├─ data/                    # pglite/ (fallback local database when DATABASE_URL is empty), gitignored, created at runtime
├─ docker/postgres/init/    # 01-roles.sh: creates the cucbong_migrate and cucbong_app roles on first start
├─ docker-compose.yml       # local Postgres 16 (localhost:5432, named volume); passwords from the root .env
├─ .env.example             # template for the root .env (passwords of the local database container only)
├─ docs/                    # product/, engineering/, plan/ (see docs/README.md)
├─ scripts/                 # mask-fixture.mjs (turns a raw capture into a masked fixture)
├─ .claude/                 # settings.json + hooks: guard.mjs (secrets, personal data), branch-guard.mjs (branches)
├─ package.json             # root scripts: dev, build, start, test, typecheck, db:up, db:down, db:psql, db:reset
├─ tsconfig.base.json       # shared strict TypeScript config
├─ vitest.config.ts         # one Vitest runner for the whole repo
└─ pnpm-workspace.yaml
```

**Folder rules:** group by feature when a folder passes about 8 files; no empty folders or `.gitkeep` ahead of time (the existing ones go away when their task adds real files); `entrypoints/`, `routes/`, `pages/` are wiring only (see `CODING-GUIDELINES.md`).

## 4. Responsibilities

Each part depends only on `core`. Extension and web never import each other.

| Part | Does | Does not | Key libraries | Related stories |
| --- | --- | --- | --- | --- |
| `packages/core` | Data types, Zod schemas, API contracts | No I/O logic | zod | All |
| `apps/extension` | Capture order API response, open snapshot tabs sequentially and capture their responses, detect captcha, offline send queue, status badge | No parsing, no AI key, never calls 1688 internal APIs itself | wxt | US-1.1, US-4.1, US-6.3 |
| `apps/server` | Receive and store raw, parse, dedupe orders, translate, write SEO, build Excel, serve SPA | No access to 1688. *(until M4)* it downloads product images from the CDN; **M4:** the extension downloads them in the user's browser and the server only plans folders | hono, drizzle-orm, pg, @electric-sql/pglite, ai, exceljs | US-1.2–1.4, E2, E3, US-4.2–4.6, E5, US-6.1–6.2 |
| `apps/web` | Order list, preview, SEO review/edit/approve, settings, export button | Never calls AI or 1688 directly | react, vite, @tanstack/react-query, shadcn/ui | US-1.4, US-4.3, E5, E6 |

## 5. Data flow

```
1688 page (logged in) ──passive read──▶ Extension ──raw JSON + user token──▶ Server ──▶ Postgres
                                                                              │  ▲
                                                               translate, SEO │  │ HTTP (same origin)
                                                                              ▼  │
                                                                     AI provider  Web app ──download──▶ .xlsx (1 sheet)
```

1. User opens a 1688 order detail page; the MAIN-world content script captures the order API response the page itself requests.
2. User clicks "Get this order"; the extension sends the raw JSON to `POST /api/ingest`.
3. For each order line the extension builds the snapshot link from `orderEntries[].id` and opens it in a real tab, one at a time, with a configurable delay (default 2–3 s). The snapshot page is client-rendered and calls the mtop snapshot API itself; the MAIN-world hook captures that response. Stops on captcha. Each raw response is sent as soon as captured. The server never fetches snapshot HTML (it would be an empty shell).
4. The server stores raw payloads, parses them into core models, and dedupes by 1688 order ID / product ID.
5. In the web app the user reviews, runs translation and SEO generation, approves content, and exports Excel.

## 6. Conventions

| Topic | Convention |
| --- | --- |
| Root scripts | `pnpm build` (web + extension) then `pnpm start` (one Node process serves API + SPA; *until M4* on `127.0.0.1`, **M4** on Render behind HTTPS) · `pnpm dev` (runs each package's `dev`: server with reload, Vite for the web, WXT for the extension) · `pnpm test` · `pnpm typecheck`. The extension builds to `apps/extension/.output/chrome-mv3`, load unpacked |
| Local port | One port for API + SPA, e.g. `5688` (assumption, configurable via `.env`) |
| Extension ↔ server | **M4:** server URL set at build time (`VITE_SERVER_URL`); each user pairs once from the web app and gets a personal extension token (stored hashed, revocable); `host_permissions` limited to 1688, the server origin and `*.alicdn.com`. Web uses a session cookie; writes need a matching `Origin`. The server side is done (T3: per-user tokens, `/api/me/extension-token`); the extension still uses the old pairing form until T5 |
| Config | `.env` in `apps/server` (port, `DATABASE_URL`; template `.env.example`, read by `src/config.ts`; no `DATABASE_URL` means a local PGlite folder `data/pglite`; `MIGRATION_DATABASE_URL` is read only by `db:migrate`). The root `.env` (template: root `.env.example`) holds only the passwords of the local Docker database and is read by `docker-compose.yml`. AI API key stored in the `settings` table, masked in UI, never committed. **M4:** production secrets (Neon connection string, session secret) only in Render env vars; `.env` is for local dev |
| Naming | Files `kebab-case.ts`; React components `PascalCase.tsx`; model fields in English with common words and units in the name (`orderId`, `unitPriceFen`, `delayMs`, `hasAiKey`); UI labels in Vietnamese |
| Tests | Co-located `*.test.ts`; parser tests use fixtures in `apps/server/test/fixtures/1688` |
| Gitignore | `data/`, `.env`, `.output/`, `node_modules/`, `test/fixtures/raw/` |
| Dependencies | `extension` → `core`; `web` → `core`; `server` → `core`; never the reverse |

## 7. Hard constraints

- Never store the 1688 password, never auto-login.
- Never call 1688 internal APIs directly; only read responses the page itself requested.
- Never add to cart, order or pay automatically.
- Snapshots: only for the order being viewed, sequential, with delay, stop on captcha. No bulk scraping.

## 8. Open points (P0 spike ended; the rest are M1 tasks)

- [x] Snapshot pages are client-rendered (mtop), so fetching HTML from the content script or server does not work; open real tabs and capture with the hook (see `P0-FINDINGS.md`).
- [x] Where the snapshot tab loop runs: **background service worker** (decided Dec 11, 2026). Queue persisted in `chrome.storage` (worker is killed when idle), one tab at a time, content script/hook only reports the result per entry. Server and offscreen document rejected (see `P0-SPIKE.md` T4). Tested in real Chrome Dec 11, 2026: random 2–4.5 s delay, no captcha seen on snapshot pages; captcha pauses the loop and the user solves it by hand.
- [ ] Extension entrypoint match patterns: currently broad `*://*.1688.com/*`; narrow after capturing 3–5 orders and the snapshot page URL.
- [ ] Hook-captured response formats: order API has a Chinese original and a 1688 machine-translated Vietnamese copy; the parser prefers the Chinese one.
- [ ] Default prompts live in `server/src/ai/`; user-edited prompts (US-4.5) stored in the DB.
- [ ] Keep `apps/web` separate from `apps/server` (proposed: separate; server serves the built SPA).
