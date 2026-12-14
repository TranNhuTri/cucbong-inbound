import { describe, expect, it } from "vitest";
import { fetchWithRetry, type RetryConfig } from "./retry";

const config: RetryConfig = { attempts: 3, timeoutMs: 1000, backoffMs: 10 };
const respond = (status: number) => new Response("", { status });

function deps(replies: (Response | Error)[]) {
  const calls = { fetch: 0, sleeps: [] as number[], retries: [] as number[] };
  return {
    calls,
    value: {
      fetchFn: async () => {
        const reply = replies[Math.min(calls.fetch++, replies.length - 1)]!;
        if (reply instanceof Error) throw reply;
        return reply;
      },
      sleep: async (ms: number) => void calls.sleeps.push(ms),
      onRetry: (attempt: number) => void calls.retries.push(attempt),
    },
  };
}

describe("fetchWithRetry", () => {
  it("returns at once on success, with no sleep", async () => {
    const d = deps([respond(200)]);
    expect((await fetchWithRetry("u", {}, config, d.value))?.status).toBe(200);
    expect(d.calls).toMatchObject({ fetch: 1, sleeps: [], retries: [] });
  });

  it("tries again after a network error and after 503, waiting longer each time", async () => {
    const d = deps([new Error("down"), respond(503), respond(200)]);
    expect((await fetchWithRetry("u", {}, config, d.value))?.status).toBe(200);
    expect(d.calls).toMatchObject({ fetch: 3, sleeps: [10, 20], retries: [2, 3] });
  });

  it("does not retry other errors: a 401 or 409 is an answer", async () => {
    for (const status of [400, 401, 404, 409, 500]) {
      const d = deps([respond(status)]);
      expect((await fetchWithRetry("u", {}, config, d.value))?.status).toBe(status);
      expect(d.calls.fetch).toBe(1);
    }
  });

  it("gives the last 5xx answer, or null when nothing ever answered", async () => {
    expect((await fetchWithRetry("u", {}, config, deps([respond(502)]).value))?.status).toBe(502);
    const d = deps([new Error("down")]);
    expect(await fetchWithRetry("u", {}, config, d.value)).toBeNull();
    expect(d.calls.fetch).toBe(3);
  });

  it("aborts a try that takes longer than the timeout", async () => {
    let aborted = false;
    const hang = {
      fetchFn: (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => init.signal?.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); })),
      sleep: async () => {},
    };
    expect(await fetchWithRetry("u", {}, { attempts: 1, timeoutMs: 20, backoffMs: 0 }, hang)).toBeNull();
    expect(aborted).toBe(true);
  });
});
