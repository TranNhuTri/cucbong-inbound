import { describe, expect, it } from "vitest";
import { roleSchema, userSchema } from "./user";

const user = {
  id: "user-1",
  email: "Staff@Example.com ",
  displayName: "Linh",
  role: "staff",
  status: "active",
  createdAt: "2026-12-14T08:00:00Z",
  lastSignInAt: null,
};

describe("roleSchema", () => {
  it("accepts manager and staff only", () => {
    expect(roleSchema.safeParse("manager").success).toBe(true);
    expect(roleSchema.safeParse("staff").success).toBe(true);
    expect(roleSchema.safeParse("admin").success).toBe(false);
  });
});

describe("userSchema", () => {
  it("trims and lowercases the email", () => {
    expect(userSchema.parse(user).email).toBe("staff@example.com");
  });

  it("rejects an unknown status, an empty displayName and a bad email", () => {
    expect(userSchema.safeParse({ ...user, status: "deleted" }).success).toBe(false);
    expect(userSchema.safeParse({ ...user, displayName: "  " }).success).toBe(false);
    expect(userSchema.safeParse({ ...user, email: "not-an-email" }).success).toBe(false);
  });

  it("never carries a password or its hash, even if the server passes one", () => {
    const parsed = userSchema.parse({ ...user, passwordHash: "scrypt$abc", password: "secret" });
    expect(parsed).not.toHaveProperty("passwordHash");
    expect(parsed).not.toHaveProperty("password");
  });
});
