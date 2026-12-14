import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry } from "./retry";

const answer = (status: number) => new Response(null, { status });
const options = { retries: 3, delayMs: 1000 };

describe("fetchWithRetry", () => {
  it("returns the first answer when the server is ready", async () => {
    const send = vi.fn().mockResolvedValue(answer(200));
    expect((await fetchWithRetry(send, { ...options, sleep: async () => {} })).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not retry a real answer such as 401 or 500", async () => {
    for (const status of [401, 404, 500]) {
      const send = vi.fn().mockResolvedValue(answer(status));
      expect((await fetchWithRetry(send, { ...options, sleep: async () => {} })).status).toBe(status);
      expect(send).toHaveBeenCalledTimes(1);
    }
  });

  it("retries a network failure and 502/503/504 with growing waits, then succeeds", async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(200));
    const sleep = vi.fn().mockResolvedValue(undefined);
    expect((await fetchWithRetry(send, { ...options, sleep })).status).toBe(200);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it("gives up after the retries: the last answer, or the last network error", async () => {
    const down = vi.fn().mockResolvedValue(answer(502));
    expect((await fetchWithRetry(down, { ...options, sleep: async () => {} })).status).toBe(502);
    expect(down).toHaveBeenCalledTimes(4);

    const offline = vi.fn().mockRejectedValue(new TypeError("offline"));
    await expect(fetchWithRetry(offline, { ...options, sleep: async () => {} })).rejects.toThrow("offline");
    expect(offline).toHaveBeenCalledTimes(4);
  });
});
