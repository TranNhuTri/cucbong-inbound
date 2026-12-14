import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lockFolder } from "./folder-lock";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "folder-lock-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("lockFolder", () => {
  it("refuses a folder that a running process holds, and says which one", () => {
    const folder = join(dir, "pglite");
    const release = lockFolder(folder, process.pid);
    expect(() => lockFolder(folder, process.pid + 1)).toThrow(`in use by process ${process.pid}`);
    release();
  });

  it("frees the folder on release, and ignores the file of a process that is gone", () => {
    const folder = join(dir, "pglite");
    lockFolder(folder, process.pid)();
    expect(existsSync(`${folder}.lock`)).toBe(false);
    writeFileSync(`${folder}.lock`, "2147483646");
    expect(() => lockFolder(folder, process.pid)()).not.toThrow();
  });
});
