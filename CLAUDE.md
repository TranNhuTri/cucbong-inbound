# CLAUDE.md

Cục Bông Inbound: local tool that pulls paid 1688 orders via a Chrome extension, translates to Vietnamese, generates Shopee SEO content with AI, and exports a 4-sheet Excel. Single user.

**Status:** scaffold only. Monorepo layout, pnpm workspace, `.gitignore`, security hook are in place; packages are empty stubs (`export {}`), no dependencies installed, no real code. Next: P0 extension spike (capture raw 1688 order JSON). Read before implementing:
- `docs/product/PRD.md`: what to build (user stories, Excel structure, AI rules)
- `docs/engineering/PROJECT-STRUCTURE.md`: stack, monorepo layout, conventions
- `docs/engineering/SECURITY.md`: secrets, personal data, 1688 safety (enforced by `.claude/hooks/guard.mjs`)
- `docs/engineering/TESTING.md`: what gets TDD, fixtures, test workflow

## Key rules

- Extension is thin: sends raw order JSON / snapshot HTML to the server, never parses.
- Only `apps/server/src/parsers/1688/` knows 1688 formats.
- All types and API schemas live in `packages/core` (Zod); apps import only from it.
- Never store the 1688 password, auto-login, call 1688 internal APIs, or auto-order/pay. Snapshots: sequential with delay, stop on captcha.
- Approved SEO content is never overwritten by re-import or regenerate.
- Code identifiers in English, UI labels in Vietnamese.

## Testing

- TDD for the 1688 parser, Zod schemas, and business logic (see `docs/engineering/TESTING.md`). Not for the P0 spike or UI.
- Never edit a test to make it pass. If a test looks wrong, ask the user.
- Fixtures come only from real, masked data. Never invent 1688 payloads.
