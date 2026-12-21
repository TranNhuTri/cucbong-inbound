# Docs index

| Folder | File | Purpose |
| --- | --- | --- |
| `product/` | `PRD.md` | What to build: user stories, Excel structure, AI rules, roadmap |
| `engineering/` | `PROJECT-STRUCTURE.md` | Stack, monorepo layout, conventions, open points |
| `engineering/` | `SECURITY.md` | Secrets, personal data, 1688 safety (enforced by `.claude/hooks/guard.mjs`) |
| `engineering/` | `TESTING.md` | What gets TDD, fixtures, test workflow |
| `engineering/` | `CODING-GUIDELINES.md` | Layering, naming, design patterns, cleanup checklist |
| `engineering/` | `GIT-WORKFLOW.md` | Branch rules (always from up-to-date `main`), commits and pushes |
| `plan/` | `PLAN.md` | Phases P0, M1, M2, M3 and their done criteria |
| `plan/` | `P0-SPIKE.md` | Task breakdown for the extension spike (done) |
| `plan/` | `P0-FINDINGS.md` | What we learned about real 1688 data |
| `plan/` | `M1-ORDER-TO-EXCEL.md` | Detailed M1 tasks T1–T12 and their state |
| `plan/` | [M2-SEO-CONTENT.md](plan/M2-SEO-CONTENT.md) | SEO through MCP, tasks T0–T8, decisions and proposals D1–D13 |
| `plan/` | [M2-T8-GUIDE.md](plan/M2-T8-GUIDE.md) | Vietnamese runbook for the M2 real-order acceptance (T8) |
| `plan/` | [UI-PRODUCT-LIST.md](plan/UI-PRODUCT-LIST.md) | Plan: product list on the order page and a product detail page for SEO edits |
| `plan/` | `M4-MULTI-USER-DEPLOY.md` | Shared workspace, extension pairing and deployment tasks |

Rule of thumb: `product/` says what and why, `engineering/` says how and what is forbidden, `plan/` says in what order.
Files refer to each other by file name; each name is unique.

## Switching between Claude Code and Codex

Open the same checkout in a fresh session. Codex starts from
[AGENTS.md](../AGENTS.md). Both tools use [CLAUDE.md](../CLAUDE.md) to find
the active milestone and its next action. Keep detailed progress in the
milestone plan. Chat history is private to each tool.

Read the task summary and confirmed decisions before applying older guidance.
For example, [M2 decision D6](plan/M2-SEO-CONTENT.md#decisions-to-confirm-before-t1-proposed-answers)
replaces the approval-based SEO rule in the PRD and testing guide. Check code
and Git history for implementation progress. Only the user can confirm manual
acceptance.

### Local Codex hooks

For local Codex, open a trusted checkout and review the PreToolUse command
in `/hooks` before trusting it. Review the scripts it calls as well.
Repeat after a hook definition changes. Node and Git must be on PATH.

`.codex/hooks.json` runs `.codex/hooks/guard.cjs` for shell and patch events.
It checks common destructive commands and sensitive paths, then reuses the
Claude security checks and the shell branch check. Branch creation may fetch
origin/main. Run `node --test .codex/hooks/guard.test.cjs` to test locally.

These checks match command text and patch headers. They cannot inspect all
script behavior, web requests or other tools. Claude permissions do not carry
over. User approval for commits, pushes and global installs remains a workflow
rule in Codex. Follow all project rules even if the hook is inactive.
