import { describe, expect, it } from "vitest";
import { PASSWORD_MIN_LENGTH, sessionResponseSchema, setPasswordRequestSchema, signInRequestSchema } from "./auth";

describe("signInRequestSchema", () => {
  it("normalizes the email and accepts any non-empty password", () => {
    const parsed = signInRequestSchema.parse({ email: " A@B.com", password: "x" });
    expect(parsed.email).toBe("a@b.com");
  });

  it("rejects an empty password and an oversized one", () => {
    expect(signInRequestSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    expect(signInRequestSchema.safeParse({ email: "a@b.com", password: "x".repeat(1025) }).success).toBe(false);
  });
});

describe("setPasswordRequestSchema", () => {
  it("requires the minimum password length", () => {
    const short = "x".repeat(PASSWORD_MIN_LENGTH - 1);
    expect(setPasswordRequestSchema.safeParse({ token: "t", password: short }).success).toBe(false);
    expect(setPasswordRequestSchema.safeParse({ token: "t", password: "x".repeat(PASSWORD_MIN_LENGTH) }).success).toBe(true);
  });

  it("requires the invite token", () => {
    expect(setPasswordRequestSchema.safeParse({ token: "", password: "x".repeat(PASSWORD_MIN_LENGTH) }).success).toBe(false);
  });
});

describe("sessionResponseSchema", () => {
  it("wraps the signed-in user", () => {
    const user = { id: "u1", email: "a@b.com", displayName: "A", role: "manager", status: "active", createdAt: "2026-12-14T08:00:00Z", lastSignInAt: null };
    expect(sessionResponseSchema.parse({ user }).user.role).toBe("manager");
  });
});
