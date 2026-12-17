import { describe, expect, it } from "vitest";
import { settingsResponseSchema, updateSettingsRequestSchema } from "./settings";

const response = { aiKeyHint: null, hasAiKey: false, exchangeRate: 3600, profitMargin: 0.3 };

describe("priorityKeywords setting (D12)", () => {
  it("is optional, so old payloads still parse", () => {
    expect(updateSettingsRequestSchema.safeParse({}).success).toBe(true);
    expect(settingsResponseSchema.safeParse(response).success).toBe(true);
  });

  it("accepts up to 2000 characters and refuses more", () => {
    expect(updateSettingsRequestSchema.safeParse({ priorityKeywords: "a".repeat(2000) }).success).toBe(true);
    expect(updateSettingsRequestSchema.safeParse({ priorityKeywords: "a".repeat(2001) }).success).toBe(false);
  });

  it("is returned in the settings response", () => {
    expect(settingsResponseSchema.parse({ ...response, priorityKeywords: "kẹp tóc càng cua" }).priorityKeywords).toBe("kẹp tóc càng cua");
  });
});
