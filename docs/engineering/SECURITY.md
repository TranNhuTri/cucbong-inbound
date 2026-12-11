# Security rules

Applies to humans and Claude. Enforced where possible by `.claude/hooks/guard.mjs`.

## Secrets
- AI API key and extension pairing token live in the `settings` DB table only. Never in code, `.env`, logs, fixtures or commits.
- `.env` holds non-secret config only (port, DB path). Commit `.env.example`, never `.env`.
- Mask secrets in the UI and in logs.

## Personal data
- Real 1688 samples (order JSON, snapshot HTML) contain names, addresses, phones. Keep unmasked ones in `apps/server/test/fixtures/raw/` (gitignored). Only masked copies go in `apps/server/test/fixtures/1688/`.
- `data/` and `*.db` are never committed or read by Claude.

## 1688 account safety
- Never store the 1688 password or auto-login.
- Never call 1688 internal APIs; only read responses the page itself requested.
- Never auto add-to-cart, order, or pay.
- Snapshots: only for the viewed order, sequential with delay, stop on captcha.
- Claude must not fetch `1688.com` from the shell or web tools.

## Server
- `/api` refuses browser origins other than localhost and the extension (`app.ts`), so other websites cannot read or change data.
- Raw payloads in `data/app.db` contain names, phones and addresses; the file is gitignored and never read by Claude.
- Bind to `localhost` only. Every ingest request requires the pairing token.
- Validate all input with the Zod schemas in `packages/core`.
