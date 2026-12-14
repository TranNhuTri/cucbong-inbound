import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database";
import { createSignInAttemptRepository, type SignInAttemptRepository } from "./sign-in-attempt-repository";

const t0 = new Date("2026-12-14T08:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);

let attempts: SignInAttemptRepository;
beforeEach(async () => {
  attempts = createSignInAttemptRepository(await openDatabase(":memory:"));
});

describe("sign-in attempts", () => {
  it("counts failures per key inside the window only", async () => {
    await attempts.recordFailure("email-a", t0);
    await attempts.recordFailure("email-a", minutes(5));
    await attempts.recordFailure("email-b", minutes(5));
    expect(await attempts.countFailuresSince("email-a", minutes(-1))).toBe(2);
    expect(await attempts.countFailuresSince("email-a", minutes(1))).toBe(1);
    expect(await attempts.countFailuresSince("email-b", minutes(-1))).toBe(1);
    expect(await attempts.countFailuresSince("nobody", minutes(-1))).toBe(0);
  });

  it("clears a key after a successful sign-in", async () => {
    await attempts.recordFailure("email-a", t0);
    await attempts.clear("email-a");
    expect(await attempts.countFailuresSince("email-a", minutes(-1))).toBe(0);
  });

  it("deletes old attempts", async () => {
    await attempts.recordFailure("email-a", t0);
    await attempts.recordFailure("email-a", minutes(60));
    await attempts.deleteOlderThan(minutes(30));
    expect(await attempts.countFailuresSince("email-a", minutes(-1))).toBe(1);
  });
});
