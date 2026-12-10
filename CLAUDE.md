# CLAUDE.md

Cục Bông Inbound: local tool that pulls paid 1688 orders via a Chrome extension, translates to Vietnamese, generates Shopee SEO content with AI, and exports a 4-sheet Excel. Single user.

**Status:** planning only, no code yet. Read before implementing:
- `docs/PRD.md`: what to build (user stories, Excel structure, AI rules)
- `docs/PROJECT-STRUCTURE.md`: stack, monorepo layout, conventions
- `docs/SECURITY.md`: secrets, personal data, 1688 safety (enforced by `.claude/hooks/guard.mjs`)

## Key rules

- Extension is thin: sends raw order JSON / snapshot HTML to the server, never parses.
- Only `apps/server/src/parsers/1688/` knows 1688 formats.
- All types and API schemas live in `packages/core` (Zod); apps import only from it.
- Never store the 1688 password, auto-login, call 1688 internal APIs, or auto-order/pay. Snapshots: sequential with delay, stop on captcha.
- Approved SEO content is never overwritten by re-import or regenerate.
- Code identifiers in English, UI labels in Vietnamese.
