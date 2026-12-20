# Codex instructions

Read [CLAUDE.md](CLAUDE.md) before every task. It and the shared documents
it references are the source of truth for Codex. Apply Claude's security and
workflow rules to Codex. Claude Code commands and settings stay in Claude Code.

## Start and resume

1. Use the status in `CLAUDE.md` to find the active plan in `docs/plan/`.
   Read the relevant task, summary, decisions and pending manual checks.
   For P0, read only the relevant task's Summary in `P0-SPIKE.md`.
2. Run `git status -sb` before editing and preserve existing work. If records
   disagree, check the code and Git history. Keep manual checks pending until
   the user confirms them.
3. Apply confirmed milestone decisions where they supersede older requirements.
   Distinguish proposals and completion criteria from decisions and results.

Before implementation, read `docs/README.md`, `docs/product/PRD.md` and these
files under `docs/engineering/`:

- `PROJECT-STRUCTURE.md`
- `SECURITY.md`
- `TESTING.md`
- `CODING-GUIDELINES.md`
- `GIT-WORKFLOW.md`
- `PR-TEMPLATE.md` (when opening a pull request)

## Implementation

- Keep capture in the extension and 1688 parsing in `apps/server/src/parsers/1688/`.
  Define shared types and Zod schemas in `packages/core`. Use English identifiers
  and Vietnamese UI labels.
- For M2, follow [the SEO plan](docs/plan/M2-SEO-CONTENT.md) for the MCP
  workflow. The staff member's AI client writes the SEO name and description.
  The service needs no AI key. Re-import preserves existing SEO content.
  AI saves require `overwrite: true` to replace it (D6). There is no approval status.
- Follow the test review workflow in `TESTING.md`. Write tests first for
  parsers, Zod schemas and business logic. Never change a test to make it pass.
  Ask the user if a test appears wrong. Never hand-write 1688 payloads.
- Start new branches from an up-to-date `main` using `GIT-WORKFLOW.md`.
  End commit messages with the Co-Authored-By line. Write PR titles and
  descriptions in English using the project template.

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

## Handoff

When project state changes, update the active task with decisions, tests run
and results, open issues, pending manual checks and the next step. Refresh
the status in `CLAUDE.md` when the milestone or next action changes. Keep
task status out of this file and credentials, personal data and chat
transcripts out of all handoff records.
