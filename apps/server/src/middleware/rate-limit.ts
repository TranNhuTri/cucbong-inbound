// Counts requests per key in a fixed window, in memory. A restart or a second instance resets it; that is fine
// for a guard against a runaway AI client, not a security boundary (tokens are long random values).
export function createRateLimiter(options: { max: number; windowMs: number; now: () => Date }) {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    // Returns 0 when the request may go on, otherwise the seconds to wait.
    take(key: string): number {
      const time = options.now().getTime();
      const current = windows.get(key);
      if (!current || time - current.start >= options.windowMs) {
        windows.set(key, { start: time, count: 1 });
        if (windows.size > 1000) for (const [k, w] of windows) if (time - w.start >= options.windowMs) windows.delete(k);
        return 0;
      }
      if (current.count < options.max) {
        current.count += 1;
        return 0;
      }
      return Math.max(1, Math.ceil((current.start + options.windowMs - time) / 1000));
    },
  };
}
