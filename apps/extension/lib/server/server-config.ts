import type { RetryConfig } from "./retry";

// Tunables for talking to the hosted server (docs/engineering/CODING-GUIDELINES.md §5).
// A sleeping free-tier server needs about a minute: 3 tries of 20 s plus the waits cover it.
export const REQUEST_RETRY: RetryConfig = { attempts: 3, timeoutMs: 20_000, backoffMs: 4000 };
