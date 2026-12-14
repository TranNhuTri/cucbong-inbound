import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isServerSlow, SLOW_AFTER_MS, subscribeServerStatus, trackRequest } from "./server-status";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("server status", () => {
  it("is not slow for a quick request", () => {
    const end = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS - 1);
    expect(isServerSlow()).toBe(false);
    end();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    expect(isServerSlow()).toBe(false);
  });

  it("turns slow after the wait and clears when the request ends, telling listeners both times", () => {
    const listener = vi.fn();
    const stop = subscribeServerStatus(listener);
    const end = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    expect(isServerSlow()).toBe(true);
    end();
    expect(isServerSlow()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it("stays slow until every slow request has ended", () => {
    const first = trackRequest();
    const second = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    first();
    expect(isServerSlow()).toBe(true);
    second();
    expect(isServerSlow()).toBe(false);
  });
});
