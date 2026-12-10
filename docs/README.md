# Docs index

| Folder | File | Purpose |
| --- | --- | --- |
| `product/` | `PRD.md` | What to build: user stories, Excel structure, AI rules, roadmap |
| `engineering/` | `PROJECT-STRUCTURE.md` | Stack, monorepo layout, conventions, open points |
| `engineering/` | `SECURITY.md` | Secrets, personal data, 1688 safety (enforced by `.claude/hooks/guard.mjs`) |
| `engineering/` | `TESTING.md` | What gets TDD, fixtures, test workflow |
| `plan/` | `PLAN.md` | Phases P0, M1, M2, M3 and their done criteria |
| `plan/` | `P0-SPIKE.md` | Task breakdown for the extension spike |
| `plan/` | `P0-FINDINGS.md` | (to be created in P0/T7) what we learned about real 1688 data |

Rule of thumb: `product/` says what and why, `engineering/` says how and what is forbidden, `plan/` says in what order.
Files refer to each other by file name; each name is unique.
