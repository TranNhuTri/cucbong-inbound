import { describe, expect, it } from "vitest";
import { createUserRequestSchema, inviteLinkResponseSchema, updateUserRequestSchema, userListResponseSchema } from "./users";

const user = { id: "u1", email: "a@b.com", displayName: "A", role: "staff", status: "active", createdAt: "2026-12-14T08:00:00Z", lastSignInAt: null };

describe("createUserRequestSchema", () => {
  it("requires email, displayName and role", () => {
    expect(createUserRequestSchema.safeParse({ email: "a@b.com", displayName: "A", role: "staff" }).success).toBe(true);
    expect(createUserRequestSchema.safeParse({ email: "a@b.com", role: "staff" }).success).toBe(false);
    expect(createUserRequestSchema.safeParse({ email: "a@b.com", displayName: "A", role: "owner" }).success).toBe(false);
  });
});

describe("updateUserRequestSchema", () => {
  it("accepts a partial update of role or status", () => {
    expect(updateUserRequestSchema.safeParse({ status: "disabled" }).success).toBe(true);
    expect(updateUserRequestSchema.safeParse({ role: "manager" }).success).toBe(true);
  });

  it("rejects an empty update and unknown values", () => {
    expect(updateUserRequestSchema.safeParse({}).success).toBe(false);
    expect(updateUserRequestSchema.safeParse({ status: "banned" }).success).toBe(false);
  });
});

describe("inviteLinkResponseSchema", () => {
  it("returns the user, the one-time link and its expiry", () => {
    const parsed = inviteLinkResponseSchema.parse({ user, inviteUrl: "https://app.example.com/invite/abc", expiresAt: "2026-12-16T08:00:00Z" });
    expect(parsed.inviteUrl).toContain("/invite/");
  });

  it("rejects a link that is not a URL", () => {
    expect(inviteLinkResponseSchema.safeParse({ user, inviteUrl: "abc", expiresAt: "2026-12-16T08:00:00Z" }).success).toBe(false);
  });
});

describe("userListResponseSchema", () => {
  it("wraps a list of users", () => {
    expect(userListResponseSchema.parse({ users: [user] }).users).toHaveLength(1);
  });
});
