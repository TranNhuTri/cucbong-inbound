# Codex instructions

Read `CLAUDE.md` at the repository root before starting each task. Follow its
shared project rules, including the handoff process. Treat references to Claude
in security and workflow rules as applying to Codex too. Claude-specific tool
commands and settings only run in Claude Code.

Before implementation, read `docs/README.md`, `docs/product/PRD.md` and these
files under `docs/engineering/`:

- `PROJECT-STRUCTURE.md`
- `SECURITY.md`
- `TESTING.md`
- `CODING-GUIDELINES.md`
- `GIT-WORKFLOW.md`
- `PR-TEMPLATE.md` (when opening a pull request)

Read the current milestone's relevant task, summary and decisions. Check
`git status -sb` before editing. Preserve existing work. If progress records
disagree, check the code and ask before assuming a manual test passed.

## Codex safeguards

Run routine reads, searches, status checks, scoped edits, tests, lint and
typechecks inside the sandbox without asking for confirmation. Request
elevation only when needed. Keep privileged operations separate from routine
commands so approval applies only to the operation that needs it.

- Never read or edit local env files (except `.env.example`), local databases,
  `data/` or raw fixture values. Use masked fixtures. Never contact 1688 from
  shell or web tools. Only the user runs `pnpm db:reset` or commits mock fixtures.
- Ask before commits, pushes or global package installs. Never force push,
  hard reset, run git clean or recursively force-delete files.
- Keep Claude configuration intact. Follow these rules even when hooks are
  unavailable. See `docs/README.md` for hook setup and scope.
- Record progress in the shared files only. Keep this file free of task status.
