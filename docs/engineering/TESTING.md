# Testing

Status: Vitest set up at M1/T1; details below are in use.

## Scope

**TDD (write tests first):**
- 1688 parser (`apps/server/src/parsers/1688/`): items, variants, unit price, quantity, totals, shipping, tracking number, seller.
- Zod schemas in `packages/core`: accept valid data, reject invalid.
- Business logic:
  - Approved SEO content is never overwritten by re-import or regenerate.
  - Order dedupe on re-import.
  - Total calculations.
  - Excel 4-sheet generation rules.

**No TDD:**
- P0 spike: throwaway code whose goal is to learn the real data.
- Extension popup and UI: verify by running it.
- AI/SEO content quality: tests only check structure (all fields present, length limits). The user judges quality.

## Fixtures

- Generated from real captures by `scripts/mask-fixture.mjs` (whitelist): structure and value formats are real, every value is mocked except enums the parser needs. Never hand-written payloads. AI output quality is tested by hand, not with fixtures.
- Raw samples live in `apps/server/test/fixtures/raw/` (gitignored). Claude never reads them.
- Mock fixtures live in `apps/server/test/fixtures/1688/`, e.g. `order-multi-variant.json`.
- Each fixture has an expected-output file (e.g. `order-multi-variant.expected.json`) written or approved by the user.

## Workflow

1. Claude proposes tests from the PRD and the fixtures' expected output.
2. The user reviews and approves the tests.
3. Claude writes code until the tests pass.
4. If a test fails, fix the code, not the test. If the test seems wrong, ask the user; do not change it silently.
5. When 1688 changes its format, add a new mock fixture first, then fix the parser.

## Setup (decided at M1/T1, Dec 11, 2026)

- Runner: Vitest 5, one root `vitest.config.ts`; `pnpm test` runs every `*.test.ts` in `packages/*/src`, `apps/server/src`, `apps/server/test`, `apps/web/src` and `apps/extension/lib`. The extension has tests only for its pure helpers in `lib/` (retry, build address, zip and file names); the rest is verified by running it.
- Timeouts: `testTimeout` and `hookTimeout` are 30 s in `vitest.config.ts`. Many server tests start PGlite or hash with scrypt, and on a small CI runner a correct test can pass the 5 s default (a different one each run). Do not add per-test timeouts to hide a hang; a test that takes more than a few seconds when run alone is the one to look at.
- Typecheck: `pnpm typecheck` runs `tsc --noEmit` in each package; shared `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, unused checks).
- Server tests: repository and services run on an in-memory database (`openDatabase(":memory:")`); routes are called through `app.request(...)` (no network); the AI is replaced by a fake `Translator`; the Excel builder is read back with ExcelJS. Real AI calls and opening the file in Excel are checked by hand.
- Shared test helpers: `apps/server/test/helpers/fixtures.ts` (loads fixtures, returns a fresh copy per call so tests can edit it). Extract to a shared place only if a second package needs it.

## Open items

- CI: `.github/workflows/ci.yml` runs lint, typecheck, test and build on every pull request and on pushes to `main`. Tests use in-memory PGlite, so CI needs no database or secrets.
