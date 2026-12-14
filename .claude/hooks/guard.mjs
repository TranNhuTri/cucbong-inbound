// PreToolUse guard: blocks actions that violate docs/engineering/SECURITY.md.
// Exit code 2 = block, stderr is shown to Claude.
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  const { tool_name: tool, tool_input: ti = {} } = input;
  const block = (msg) => {
    console.error(`Blocked by security guard: ${msg} (see docs/engineering/SECURITY.md)`);
    process.exit(2);
  };

  const norm = (p) => String(p || "").replace(/\\/g, "/");
  const sensitivePath = (p) => {
    p = norm(p);
    if (/(^|\/)\.env\.example$/.test(p)) return false;
    return (
      /(^|\/)\.env(\.|$)/.test(p) ||
      /(^|\/)data\//.test(p) ||
      /\.(db|db-journal|sqlite)$/.test(p) ||
      /test\/fixtures\/raw\//.test(p)
    );
  };

  // File tools: no touching secrets / personal data
  if (["Read", "Edit", "Write", "NotebookEdit"].includes(tool)) {
    if (sensitivePath(ti.file_path)) block(`access to sensitive file ${ti.file_path}`);
  }

  // A Postgres URL with a real password. Placeholders (USER:PASSWORD, <password>, ${VAR}, ***) are allowed.
  const dbUrlWithPassword = (text) => {
    const urls = String(text).match(/postgres(?:ql)?:\/\/[^\s:@/'"`]+:[^\s@/'"`]+@/gi) ?? [];
    return urls.some((url) => {
      const password = url.replace(/^postgres(?:ql)?:\/\/[^:]+:/i, "").slice(0, -1);
      return !/^(PASSWORD|password|<.*>|\$\{.*\}|\$[A-Z_]+|%.*%|\*+|x+|\[.*\])$/.test(password);
    });
  };

  // Write/Edit: no hardcoded keys
  if (tool === "Write" || tool === "Edit") {
    const content = ti.content ?? ti.new_string ?? "";
    if (/\b(sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,})\b/.test(content)) {
      block("looks like a hardcoded API key");
    }
    if (dbUrlWithPassword(content)) block("database connection string with a password (keep it in Render env vars)");
  }

  if (tool === "Bash" || tool === "PowerShell") {
    const cmd = String(ti.command || "");
    const net = /\b(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|fetch)\b/i;
    if (net.test(cmd) && /1688\.com/i.test(cmd)) block("network call to 1688.com");
    if (/\b(cat|type|Get-Content|gc|less|more|head|tail|grep|rg|sed)\b[^|;&]*\.env(\s|$|\.(?!example))/i.test(cmd)) {
      block("reading .env");
    }
    if (/\b(cat|type|Get-Content|sqlite3)\b[^|;&]*(\.db|\.sqlite|\/data\/|test\/fixtures\/raw)/i.test(cmd)) {
      block("reading local data or raw fixtures");
    }
    if (dbUrlWithPassword(cmd) && />|Set-Content|Out-File|Add-Content|\btee\b/i.test(cmd)) {
      block("writing a database connection string with a password to a file");
    }
    if (/git\s+add\b/.test(cmd) && /(\s-f\b|--force|\.env(\s|$)|\bdata\/|\.db\b|fixtures\/raw)/.test(cmd)) {
      block("staging ignored or sensitive files");
    }
  }

  process.exit(0);
});
