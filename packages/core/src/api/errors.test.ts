import { describe, expect, it } from "vitest";
import { apiErrorSchema } from "./errors";

describe("apiErrorSchema", () => {
  it("accepts every known error code", () => {
    for (const error of ["unauthorized", "forbidden", "validation", "version_conflict", "lock_held", "rate_limited", "invite_invalid", "email_taken", "not_found"]) {
      expect(apiErrorSchema.safeParse({ error, message: "x" }).success).toBe(true);
    }
  });

  it("rejects an unknown code and a missing message", () => {
    expect(apiErrorSchema.safeParse({ error: "boom", message: "x" }).success).toBe(false);
    expect(apiErrorSchema.safeParse({ error: "forbidden" }).success).toBe(false);
  });
});
