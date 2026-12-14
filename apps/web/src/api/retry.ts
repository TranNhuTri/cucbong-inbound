// The free Render server sleeps and takes about a minute to wake. Reads are tried again while it starts.
const RETRY_STATUSES = new Set([502, 503, 504]);

export interface RetryOptions {
  retries: number;
  delayMs: number;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// Retries on a network failure or a "server not ready" status; waits delayMs, then twice that, and so on.
export async function fetchWithRetry(send: () => Promise<Response>, { retries, delayMs, sleep = wait }: RetryOptions): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= retries;
    try {
      const response = await send();
      if (last || !RETRY_STATUSES.has(response.status)) return response;
    } catch (error) {
      if (last) throw error;
    }
    await sleep(delayMs * 2 ** attempt);
  }
}
