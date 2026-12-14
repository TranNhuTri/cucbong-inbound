import { describe, expect, it } from "vitest";
import { generateToken, hashToken, tokenHint } from "./tokens";

describe("tokens", () => {
  it("generates long, URL-safe, different values", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43,}$/);
  });

  it("hashes to a stable SHA-256 hex string that does not contain the token", () => {
    const token = generateToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).not.toBe(hashToken(generateToken()));
  });

  it("shows only the last 4 characters as a hint", () => {
    expect(tokenHint("abcdefghij")).toBe("…ghij");
  });
});
