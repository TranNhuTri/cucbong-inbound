# Git workflow

## Branches
- Every new branch starts from an **up-to-date `main`**, never from another feature branch:
  ```
  git checkout main
  git pull --ff-only origin main
  git checkout -b <type>/<short-name>
  ```
- Names: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `spike/…`; lowercase, kebab-case, readable (e.g. `feat/m1-order-to-excel`).
- One phase or task group per branch. Finished branches merge into `main` by pull request; start the next branch only after pulling the merged `main`.
- Uncommitted work blocks the checkout: `git stash push -u`, switch, then `git stash pop` on the new branch.

## Enforcement
`.claude/hooks/branch-guard.mjs` (PreToolUse on Bash/PowerShell) blocks `git checkout -b`, `git switch -c`, `git branch <name>` and `git worktree add -b` unless the current branch is `main` and equals `origin/main` after a fetch. One chained command (`git checkout main && git pull … && git checkout -b …`) is accepted.

## Pull requests
Title and description are in English and follow `PR-TEMPLATE.md`; the template is pre-filled from `.github/pull_request_template.md`.

## Commits and pushes
Need user approval. Commit messages follow the repo's `type(scope): summary` style and end with the Co-Authored-By line.
