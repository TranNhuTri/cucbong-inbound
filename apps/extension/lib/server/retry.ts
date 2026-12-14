// A free-tier server sleeps when idle and needs about a minute to wake: a request that fails or gets
// 502/503/504 is tried again a few times before the user is told. Pure: fetch and sleep are passed in.
export interface RetryConfig {
  attempts: number;
  timeoutMs: number;
  backoffMs: number;
}

export interface RetryDeps {
  fetchFn: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  /** Called before each new try: the server is probably waking up. */
  onRetry?: (nextAttempt: number) => void;
}

const RETRY_STATUSES = new Set([502, 503, 504]);

/** The last response (even a 5xx one), or null when no try got an answer. */
export async function fetchWithRetry(url: string, init: RequestInit, config: RetryConfig, deps: RetryDeps): Promise<Response | null> {
  let last: Response | null = null;
  for (let attempt = 1; attempt <= config.attempts; attempt++) {
    if (attempt > 1) {
      deps.onRetry?.(attempt);
      await deps.sleep(config.backoffMs * (attempt - 1));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      last = await deps.fetchFn(url, { ...init, signal: controller.signal });
      if (!RETRY_STATUSES.has(last.status)) return last;
    } catch {
      last = null; // network error or timeout
    } finally {
      clearTimeout(timer);
    }
  }
  return last;
}
