import { describe, expect, it } from "vitest";
import { settingsResponseSchema, updateSettingsRequestSchema } from "./settings";

describe("updateSettingsRequestSchema", () => {
  it("accepts a partial update", () => {
    expect(updateSettingsRequestSchema.safeParse({ exchangeRate: 3600 }).success).toBe(true);
    expect(updateSettingsRequestSchema.safeParse({ aiKey: "sk-test-1234" }).success).toBe(true);
  });

  it("rejects an exchangeRate of 0 or less, and a negative profitMargin", () => {
    expect(updateSettingsRequestSchema.safeParse({ exchangeRate: 0 }).success).toBe(false);
    expect(updateSettingsRequestSchema.safeParse({ exchangeRate: -5 }).success).toBe(false);
    expect(updateSettingsRequestSchema.safeParse({ profitMargin: -0.1 }).success).toBe(false);
  });
});

describe("settingsResponseSchema", () => {
  const response = { aiKeyHint: "…1234", hasAiKey: true, exchangeRate: 3600, profitMargin: 0.3 };

  it("has only aiKeyHint and hasAiKey, never aiKey", () => {
    const parsed = settingsResponseSchema.parse(response);
    expect(Object.keys(parsed).sort()).toEqual(["aiKeyHint", "exchangeRate", "hasAiKey", "profitMargin"]);
  });

  it("strips a full aiKey if someone adds it", () => {
    const parsed = settingsResponseSchema.parse({ ...response, aiKey: "sk-test-full-secret" });
    expect(parsed).not.toHaveProperty("aiKey");
  });
});
