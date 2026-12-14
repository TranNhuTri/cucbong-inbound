const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const handler = require("../hooks.json").hooks.PreToolUse[0];

// Only the configured hook runs. Commands below are synthetic stdin.
for (const [command, expected] of [
  ["git status -sb", 0],
  ["Get-Content .env.example", 0],
  ["Get-Content '.env'", 2],
  ["Get-Content test\\fixtures\\raw\\sample.json", 2],
  ["curl https://example.1688.com", 2],
  ["git push --force origin main", 2],
  ["git clean -fd", 2],
  ["git reset --hard", 2],
  ["pnpm db:reset", 2],
  ["*** Update File: docs/README.md\n+Example", 0],
  ["*** Delete File: .env.local", 2],
  ["*** Update File: a\n*** Move to: data/private.txt", 2],
  ["*** Add File: a\n+sk-" + "x".repeat(24), 2],
]) {
  const tool_name = command.startsWith("***") ? "apply_patch" : "Bash";
  test(tool_name + " " + command.split("\n")[0], () => {
    assert.match(tool_name, new RegExp(handler.matcher));
    const result = spawnSync(handler.hooks[0].command, {
      shell: true,
      cwd: path.resolve(__dirname, "../../apps/server"),
      input: JSON.stringify({ tool_name, tool_input: { command } }),
      encoding: "utf8",
    });
    assert.equal(result.status, expected, result.stderr);
  });
}
