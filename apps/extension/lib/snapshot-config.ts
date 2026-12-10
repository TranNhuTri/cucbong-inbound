// Tunables for the snapshot loop in one place (docs/engineering/CODING-GUIDELINES.md §5).
export const SNAPSHOT_CONFIG = {
  /** Random pause between two snapshot tabs: small, but never a fixed rhythm. */
  delayMinMs: 2000,
  delayMaxMs: 4500,
  /** No snapshot response within this time -> assume captcha / stuck page and ask the user. */
  captureTimeoutMs: 30_000,
  /** How often a snapshot tab looks for a captcha widget, and for how long. */
  captchaPollMs: 1000,
  captchaWatchMs: 180_000,
} as const;

/** Inject `rand` in tests; defaults to Math.random. */
export function jitterDelayMs(rand: () => number = Math.random): number {
  const { delayMinMs, delayMaxMs } = SNAPSHOT_CONFIG;
  return Math.round(delayMinMs + rand() * (delayMaxMs - delayMinMs));
}
