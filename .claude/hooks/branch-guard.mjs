// PreToolUse guard: every new branch starts from an up-to-date main (docs/engineering/GIT-WORKFLOW.md).
// Exit code 2 = block, stderr is shown to Claude.
import { execFileSync } from "node:child_process";

let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  const cmd = String(input.tool_input?.command || "");
  const block = (msg) => {
    console.error(`Blocked by branch guard: ${msg} (see docs/engineering/GIT-WORKFLOW.md)`);
    process.exit(2);
  };

  const createsBranch =
    /\bgit\s+(checkout\s+-[bB]|switch\s+-[cC]|worktree\s+add\s+-[bB]|branch\s+(?!-|$))/.test(cmd);
  if (!createsBranch) process.exit(0);

  // One chained command may do the whole sequence: checkout main, pull, then create the branch.
  const hasPull = /\bgit\s+pull\b/.test(cmd);
  const switchesToMain = /\bgit\s+(checkout|switch)\s+main\b/.test(cmd);
  if (hasPull && switchesToMain) process.exit(0);

  const git = (...args) =>
    execFileSync("git", args, {
      cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(),
      encoding: "utf8",
      timeout: 20000,
    }).trim();

  try {
    git("fetch", "origin", "main", "--quiet");
    const current = git("rev-parse", "--abbrev-ref", "HEAD");
    if (current !== "main") {
      block(`you are on '${current}'. Run: git checkout main && git pull --ff-only origin main, then create the branch`);
    }
    if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) {
      block("local main is not up to date with origin/main. Run: git pull --ff-only origin main first");
    }
  } catch (e) {
    block(`could not verify main is up to date (${e.message.split("\n")[0]}). Fix git/network, then retry`);
  }
  process.exit(0);
});
