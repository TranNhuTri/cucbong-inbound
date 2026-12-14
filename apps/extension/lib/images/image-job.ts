import { IMAGE_CONFIG } from "./image-config";

// Progress of the one running image download, shared by the worker (writes) and the snapshot page and popup (read).
const KEY = "imageJob";

export interface ImageJob {
  run: "idle" | "running" | "done" | "error";
  /** One line for the user. */
  message: string;
  done: number;
  total: number;
  /** Image links that could not be downloaded. */
  failed: string[];
  updatedAt: number;
}

export const IDLE_JOB: ImageJob = { run: "idle", message: "", done: 0, total: 0, failed: [], updatedAt: 0 };

export async function loadImageJob(): Promise<ImageJob> {
  const stored = await browser.storage.local.get(KEY);
  return (stored[KEY] as ImageJob | undefined) ?? IDLE_JOB;
}

export async function saveImageJob(job: Omit<ImageJob, "updatedAt">): Promise<void> {
  await browser.storage.local.set({ [KEY]: { ...job, updatedAt: Date.now() } satisfies ImageJob });
}

export function isImageJobRunning(job: ImageJob, now: number): boolean {
  return job.run === "running" && now - job.updatedAt < IMAGE_CONFIG.staleJobMs;
}

export function onImageJobChange(listener: (job: ImageJob) => void): void {
  browser.storage.onChanged.addListener((changes) => {
    const change = changes[KEY];
    if (change) listener((change.newValue as ImageJob | undefined) ?? IDLE_JOB);
  });
}
