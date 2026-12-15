# Writing a pull request

The template is `.github/pull_request_template.md`; GitHub pre-fills it in the description when a PR is opened. This guide explains how to fill each section. For branches and commits see `GIT-WORKFLOW.md`.

**Language:** write the PR title and description in English. UI labels in the product stay Vietnamese; that rule applies to code, not to PR text.

## Title
Same style as commits in this repo: `type(scope): summary`, lowercase, no trailing period.

- `type`: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`
- `scope`: `extension`, `server`, `web`, `core`, `images`, `ci`, ...
- For M4 tasks add the task id, e.g. `feat(extension): M4 T5 pairing, wake-up retry, snapshot lock`

## Sections

| Section | What to write |
|---|---|
| Summary | 1-3 sentences: what changed and **why**. Do not repeat the diff. |
| Task / milestone | The task in `docs/plan/`, e.g. `M4 T6`. |
| Main changes | Bullets by behavior (what users or the system now do differently), not a file list. |
| How to verify | Commands you ran and the result, plus what you tried by hand (e.g. on a real 1688 order). Say so if something was not run. |
| Checklist | Tick what holds; strike through items that do not apply and give a short reason. |
| Notes for reviewers | Risks, work left out, items **waiting for the user's manual check**. |

## Project rules
- Keep secrets, `.env` files, raw captures and personal data out of the description, screenshots and logs (see `SECURITY.md`).
- Write "confirmed" for manual acceptance only after the user confirms it; until then write "pending user check".
- If the project state changes, update the task in `docs/plan/` and the status in `CLAUDE.md` in the same PR.
- One PR per task or task group; branch from the latest `main`.
- PR descriptions created by Claude end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Example

```
feat(extension): add image downloads to order pages and popup

## Summary
Add image download buttons to the order page and the extension popup, since the server no longer handles images.

## Task / milestone
M4 T5-T6

## Main changes
- Image download panel on the 1688 order page
- Popup downloads images for the selected order

## How to verify
- [x] `pnpm test` passes
- [x] Tried on a real order: panel and popup both download (confirmed by the user)
```
