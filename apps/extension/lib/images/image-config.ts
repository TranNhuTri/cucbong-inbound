// Tunables for the image download (docs/engineering/CODING-GUIDELINES.md §5).
export const IMAGE_CONFIG = {
  /** Random pause between two images: the same slow, human pace as the snapshot pages. */
  delayMinMs: 300,
  delayMaxMs: 900,
  /** One image taking longer than this counts as failed. */
  fetchTimeoutMs: 30_000,
  /** The zip is built in memory: past this size, ask the user to download one product at a time. */
  maxZipBytes: 150 * 1024 * 1024,
  /** A "running" job that has not changed for this long is a killed worker, not a live job. */
  staleJobMs: 2 * 60_000,
} as const;
