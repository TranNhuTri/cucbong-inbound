# Coding Guidelines (for Claude and humans)

Rules for generating code in this repo. They complement `PROJECT-STRUCTURE.md` (where things live), `SECURITY.md` (what is forbidden) and `TESTING.md` (what gets TDD). Goal: small, boring, easy to scale and maintain. Single user, local tool, so no speculative generality.

## 1. Before writing code

1. Read the neighbouring files and reuse existing helpers/types. Search before creating.
2. Put code in the layer that owns it (section 2). If unsure, check `PROJECT-STRUCTURE.md` section 4.
3. Change only what the task needs. Do not reformat or rename unrelated code.
4. Finish with `pnpm -r --if-present typecheck` (and `build` for the extension). Fix, do not silence (`any`, `@ts-ignore`; `@ts-expect-error` only with a reason comment).

## 2. Layering and boundaries

| Layer | Rule |
| --- | --- |
| `entrypoints/` (extension), `routes/` (server), `pages/` (web) | **Wiring only**: register listeners/routes, call into `lib/`, `services`, hooks. No business logic, no parsing. |
| `lib/` (extension), domain modules (server) | Small single-purpose modules; pure functions where possible; side effects isolated at the edge. |
| `packages/core` | Zod schemas and inferred types only. Derive types with `z.infer`, never hand-write a type next to its schema. |
| `parsers/1688/` | The only code that knows 1688 field names. Input raw JSON, output core models. Pure functions. |

Dependency direction: apps -> `core`; never the reverse; extension and web never import each other.

## 3. Design patterns (use when the problem appears, not before)

| Situation | Pattern | Example |
| --- | --- | --- |
| React to events without coupling to the source | **Observer / listener callback** | `lib/capture/network-observer.ts` (`observeFetch(listener)`) |
| Many variants of a message/type, each needs handling | **Handler map keyed by discriminant** with an exhaustive mapped type, so a new variant fails to compile until handled | `handlers` in `order.content.ts` |
| Several interchangeable implementations (AI provider, 1688 response version, export format) | **Strategy**: one interface in `core`/module, implementations registered in a map; callers depend on the interface | AI layer, parsers per API version |
| External service (DB, AI, 1688 capture) | **Port + adapter**: define a small interface, keep the vendor SDK inside one adapter file | `ai/`, `db/` repositories |
| Stateful buffer or cache | Small **class/store with a narrow API** instead of a shared mutable array | `lib/capture/capture-store.ts` |
| Complex object assembly (Excel workbook, prompts) | **Builder**: one function per sheet/section, composed by a top-level builder | `excel/` |
| Cross-cutting rules (retry, delay, captcha stop) | **Decorator / higher-order function** around the action | snapshot loop |

Do not add a pattern for a single use. Three similar lines beat a premature abstraction; extract on the second real duplicate.

## 4. TypeScript style

- `strict` on. No `any`; use `unknown` and narrow (Zod `safeParse` at every trust boundary: server input, AI output, raw 1688 JSON).
- Discriminated unions + exhaustive handling over boolean flags and optional soup.
- Prefer pure functions and `const`. Inject time/randomness (`now = new Date()`) so tests are deterministic.
- Functions do one thing and stay short (about 30 lines). Extract when a function needs a comment to explain a block.
- Names: files `kebab-case.ts`; identifiers in English; UI strings in Vietnamese and kept in one place per screen so they are easy to change.
- Naming must be clear and use common words: say what the thing is, not how it is stored or what 1688 calls it (`productId`, not `sourceId`; `rawData`, not `payload`; `type`, not `kind`; `exchangeRate`, not `defaultRate`).
- Put the unit in the name when a number has one (`unitPriceFen`, `delayMs`). Booleans read as a question (`hasAiKey`, `isBlocked`). Avoid abbreviations and jargon unless every reader knows them.
- Keep a flat folder under about 8 files; past that, group by feature. Do not create empty folders or `.gitkeep` ahead of time.
- Comments explain **why** (constraints, 1688 quirks, security), never what. Delete dead code and commented-out code; git has history.
- No unused exports, params, files or `.gitkeep` in folders that already have files.
- Errors: fail loudly with context at boundaries; swallow only where breaking the host page is worse (the MAIN-world hook), and say why in a comment.

## 5. Scalability and maintainability

- **Config over constants in code**: delays, limits, allowlists in one named const/module, not scattered literals.
- **Data-driven over branching**: lists/maps (`WANTED_APIS`, handler maps) instead of long `if/else` chains.
- **Idempotent and re-runnable**: ingest, parse and export can run twice with the same result (dedupe by 1688 order/product ID). Approved SEO content is never overwritten.
- **Raw first**: store raw payloads, parse later, so a 1688 format change means a parser fix plus re-parse, not re-capture.
- **Version the unstable edge**: when 1688 changes a format, add a new parser variant and keep the old one tested by its fixture.
- Keep modules testable without a browser/network: logic in plain functions, browser APIs (`browser.*`, `window`, `fetch`) only in thin adapters.

## 6. Security reminders (enforced by `.claude/hooks/guard.mjs`)

- Never read or print values from `apps/server/test/fixtures/raw/` (name, phone, address); look at structure only.
- Never call 1688 yourself; the extension only observes what the page requests.
- Render untrusted text with `textContent`, never `innerHTML`.
- No secrets in code or logs; AI keys live in the `settings` table. Extension tokens, session ids and invite links are stored only as hashes and never logged.
- Every server route declares which role may call it (none, staff or manager); a route without a role check is a bug.
- Database access goes through Drizzle with parameters; never build SQL by concatenating input.

## 7. Cleanup checklist (run on every change)

- [ ] No unused imports, variables, exports, files, fields (for example data derivable from another field).
- [ ] No duplicated logic that now has two callers.
- [ ] Entry points still wiring-only.
- [ ] Types come from `core` (or `lib/messages.ts` during the spike), not redeclared.
- [ ] Typecheck and tests pass; behavior unchanged unless the task says otherwise.
- [ ] Docs updated if layout or conventions changed.
