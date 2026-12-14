import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// A local PGlite folder can be opened by one process only: a second process (for example create-manager
// while the server runs) would write to its own copy and the server would never see it.
// A file next to the folder records who has it; a dead process's file is ignored.
export function lockFolder(folder: string, pid = process.pid): () => void {
  const file = `${folder.replace(/[\\/]+$/, "")}.lock`;
  if (existsSync(file)) {
    const owner = Number(readFileSync(file, "utf8").trim());
    if (Number.isInteger(owner) && owner !== pid && isAlive(owner)) {
      throw new Error(`The database folder ${folder} is in use by process ${owner}. Stop the server first, then run this again.`);
    }
  }
  writeFileSync(file, String(pid));
  return () => rmSync(file, { force: true });
}
