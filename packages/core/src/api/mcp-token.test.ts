import { describe, expect, it } from "vitest";
import { mcpTokenCreatedSchema, mcpTokenInfoSchema } from "./mcp-token";

describe("mcpTokenCreatedSchema", () => {
  it("carries the full token, shown once", () => {
    const parsed = mcpTokenCreatedSchema.parse({ token: "cbm_full_secret_token", hint: "…oken", createdAt: "2026-12-16T08:00:00Z" });
    expect(parsed.token).toBe("cbm_full_secret_token");
  });

  it("rejects an empty token", () => {
    expect(mcpTokenCreatedSchema.safeParse({ token: "", hint: "…", createdAt: "2026-12-16T08:00:00Z" }).success).toBe(false);
  });
});

describe("mcpTokenInfoSchema", () => {
  const info = { hint: "…oken", createdAt: "2026-12-16T08:00:00Z", lastUsedAt: null };

  it("accepts hint, createdAt and lastUsedAt", () => {
    expect(mcpTokenInfoSchema.safeParse(info).success).toBe(true);
    expect(mcpTokenInfoSchema.safeParse({ ...info, lastUsedAt: "2026-12-16T09:00:00Z" }).success).toBe(true);
  });

  it("never lets the full token through", () => {
    expect(mcpTokenInfoSchema.safeParse({ ...info, token: "cbm_full_secret_token" }).success).toBe(false);
  });
});
