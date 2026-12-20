---
name: open-pr
description: Commit the finished task, push the branch, open a pull request in this repo's format, watch CI, and merge when the user has said to. Use when the user asks to commit, create a PR, or "commit và tạo PR".
---

# Open a pull request (Cục Bông Inbound)

Follow `docs/engineering/PR-TEMPLATE.md` and `docs/engineering/GIT-WORKFLOW.md`; this skill is the order of steps. Commit, push and merge need the user's approval: act only if the request covers them (for example "commit, tạo PR, theo dõi CI và merge"); otherwise ask once before the first outward step.

## 1. Check the state
- `git status --short` and `git branch --show-current`. Never commit on `main`; the branch must be `<type>/<name>` and started from an up-to-date `main`.
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. If something fails, fix the code (never edit a test to pass) and say so in the PR.
- Make sure `docs/plan/` (the task's notes, tests run, open issues, next step) and the status line in `CLAUDE.md` match the new state. Mark manual acceptance as "pending user check" until the user confirms.

## 2. Commit only this task's files
- Stage files by name or folder. Files that changed before the task and are not part of it (check with `git diff` if unsure, for example `AGENTS.md`, `docs/README.md`) stay out; mention them to the user.
- Never stage `.env*`, raw captures in `apps/server/test/fixtures/raw/`, or anything with personal data.
- Message: `type(scope): summary` (lowercase, no final period; M-tasks as `feat(server): add M2 T5 ...`), a short body on the why, and the Co-Authored-By line from the session's attribution reminder. Use a heredoc.
- Line endings are LF (`.gitattributes`). If a script rewrote a file with CRLF, convert it back before staging.

## 3. Push and open the PR
- `git push -u origin <branch>`. Never force-push.
- `gh pr create --base main --title "<same as the commit title>" --body ...`. Title and body are **English**. Fill every section of `.github/pull_request_template.md`: Summary (what and why), Task / milestone, Main changes (behaviour, not files), How to verify (commands and results; say what was not run), Checklist (tick what holds; strike through what does not apply), Notes for reviewers (risks, work left out, items pending the user's check).
- End the body with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- No secrets, tokens, emails or personal data in the title, body or logs.

## 4. Watch CI
- `gh pr checks <number> --watch --interval 20`.
- If it fails, read `gh run view <run-id> --log-failed`. Decide whether it is caused by the change or is flaky (for example a 5-second timeout on a slow runner in a test the change did not touch). A flaky timeout: `gh run rerun <run-id> --failed` once and report it. A real failure: fix on the branch, push, watch again. Do not edit tests to make them pass; ask the user if a test looks wrong.

## 5. Merge (only when the user asked for it)
- `gh pr merge <number> --squash --delete-branch --subject "<title> (#<number>)" --body "<Co-Authored-By line>"` (the repo history is squash merges with the PR number in the title).
- Then `git checkout main && git pull --ff-only origin main` and check `git log --oneline -2`.
- Delete only branches that belong to this PR; list other leftover branches and ask.

## 6. Report
Say in a few lines: PR link and number, CI result (including any rerun and why), what was merged, what stays pending for the user (manual checks, open follow-ups), and the next task.
