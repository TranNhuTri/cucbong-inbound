const { spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
function block(reason) {
  console.error(reason);
  process.exit(2);
}

function check(script, tool_name, tool_input) {
  const result = spawnSync(process.execPath, [path.join(root, ".claude/hooks", script)], {
    cwd: root,
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    input: JSON.stringify({ tool_name, tool_input }),
    encoding: "utf8",
    timeout: 82000,
  });
  if (result.status !== 0) {
    block(result.status === 2 ? result.stderr.trim() : "Could not run " + script);
  }
}

// Codex sends shell commands and unified patches in tool_input.command.
try {
  const { tool_name, tool_input } = JSON.parse(readFileSync(0, "utf8"));
  const command = tool_input.command;
  if (typeof command !== "string") block("Expected a command or patch.");
  if (tool_name === "apply_patch") {
    const files = [...command.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)];
    if (!files.length) block("Could not identify patch targets.");
    const content = command.split(/\r?\n/).filter(line => line.startsWith("+")).join("\n");
    for (const [, file] of files) {
      check("guard.mjs", "Edit", { file_path: path.normalize(file.trim()).toLowerCase(), content });
    }
  } else if (tool_name === "Bash") {
    const cmd = command.replace(/\\/g, "/");
    if (/\bgit\s+(?:clean\b|reset\b[^\n;&|]*--hard|push\b[^\n;&|]*(?:--force|-f\b|\s\+))|\brm\s+-(?:rf|fr)\b|\bpnpm\s+(?:run\s+)?db:reset\b/i.test(cmd)) {
      block("Destructive command prohibited by project rules.");
    }
    if (/(?:^|[\s/'"=])(?:\.env(?!\.example\b)(?:\.|\b)|data\/|fixtures\/raw\b)|\.(?:db|sqlite)\b/i.test(cmd)) {
      block("Sensitive local path in command.");
    }
    check("guard.mjs", "Bash", { command: cmd });
    check("branch-guard.mjs", "Bash", { command });
  } else {
    block("Unexpected hook input.");
  }
} catch {
  block("Could not validate Codex hook input.");
}
