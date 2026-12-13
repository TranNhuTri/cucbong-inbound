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
| `plan/` | `M2-SEO-CONTENT.md` | Detailed M2 tasks T1–T8, decisions D1–D6 to confirm |

Rule of thumb: `product/` says what and why, `engineering/` says how and what is forbidden, `plan/` says in what order.
Files refer to each other by file name; each name is unique.
