import { describe, expect, it } from "vitest";
import { extensionTokenCreatedSchema, extensionTokenInfoSchema } from "./extension-token";

describe("extensionTokenCreatedSchema", () => {
  it("carries the full token, shown once", () => {
    const parsed = extensionTokenCreatedSchema.parse({ token: "cb_full_secret_token", hint: "…oken", createdAt: "2026-12-14T08:00:00Z" });
    expect(parsed.token).toBe("cb_full_secret_token");
  });

  it("rejects an empty token", () => {
    expect(extensionTokenCreatedSchema.safeParse({ token: "", hint: "…", createdAt: "2026-12-14T08:00:00Z" }).success).toBe(false);
  });
});

describe("extensionTokenInfoSchema", () => {
  const info = { hint: "…oken", createdAt: "2026-12-14T08:00:00Z", lastUsedAt: null };

  it("accepts hint, createdAt and lastUsedAt", () => {
    expect(extensionTokenInfoSchema.safeParse(info).success).toBe(true);
  });

  it("never lets the full token through", () => {
    expect(extensionTokenInfoSchema.safeParse({ ...info, token: "cb_full_secret_token" }).success).toBe(false);
  });
});
