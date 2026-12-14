import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse batter", hash)).toBe(false);
  });

  it("gives a different hash each time, and never contains the password", async () => {
    const a = await hashPassword("same password 1");
    const b = await hashPassword("same password 1");
    expect(a).not.toBe(b);
    expect(a).not.toContain("same password 1");
  });

  it("stores the cost parameters in the hash so they can change later", async () => {
    expect((await hashPassword("some password 1")).startsWith("scrypt$")).toBe(true);
  });

  it("rejects a malformed or foreign hash instead of throwing", async () => {
    for (const bad of ["", "plain", "scrypt$1$2", "bcrypt$abc$def", "scrypt$x$8$1$abcd$abcd"]) {
      expect(await verifyPassword("anything", bad)).toBe(false);
    }
  });
});
