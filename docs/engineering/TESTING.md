# Testing

Status: draft. Test runner and details are finalized at M1, once real fixtures exist (see `P0-SPIKE.md` T5).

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

- Only real data, masked by the user (names, addresses, phones). Never invented payloads.
- Raw samples live in `apps/server/test/fixtures/raw/` (gitignored). Claude never reads them.
- Masked fixtures live in `apps/server/test/fixtures/`, e.g. `order-multi-variant.json`.
- Each fixture has an expected-output file (e.g. `order-multi-variant.expected.json`) written or approved by the user.

## Workflow

1. Claude proposes tests from the PRD and the fixtures' expected output.
2. The user reviews and approves the tests.
3. Claude writes code until the tests pass.
4. If a test fails, fix the code, not the test. If the test seems wrong, ask the user; do not change it silently.
5. When 1688 changes its format, add a new masked fixture first, then fix the parser.

## Open items (decide at M1)

- Test runner (likely Vitest, to match the TypeScript monorepo).
- Where shared test helpers live.
- Whether to add a CI check.
