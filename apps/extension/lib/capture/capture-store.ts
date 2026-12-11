import type { CapturedEntry } from "../messages";

/** In-memory buffer of captured responses; lives and dies with the page. */
export class CaptureStore {
  private entries: CapturedEntry[] = [];

  add(entry: CapturedEntry): void {
    this.entries.push(entry);
  }

  list(): CapturedEntry[] {
    return this.entries;
  }

  clear(): void {
    this.entries = [];
  }
}
