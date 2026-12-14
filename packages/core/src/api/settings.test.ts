import { describe, expect, it } from "vitest";
import { settingsResponseSchema, updateOrderInputsRequestSchema, updateSettingsRequestSchema } from "./settings";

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

describe("updateOrderInputsRequestSchema", () => {
  it("accepts a partial update and null to clear a field", () => {
    expect(updateOrderInputsRequestSchema.safeParse({ warehouseFeeVnd: 50000, expectedVersion: 1 }).success).toBe(true);
    expect(updateOrderInputsRequestSchema.safeParse({ notes: null, expectedVersion: 1 }).success).toBe(true);
  });

  it("rejects a negative weight and an exchangeRate of 0", () => {
    expect(updateOrderInputsRequestSchema.safeParse({ weightGrams: -1, expectedVersion: 1 }).success).toBe(false);
    expect(updateOrderInputsRequestSchema.safeParse({ exchangeRate: 0, expectedVersion: 1 }).success).toBe(false);
  });

  it("requires expectedVersion so nobody overwrites an edit they have not seen", () => {
    expect(updateOrderInputsRequestSchema.safeParse({ notes: "x" }).success).toBe(false);
  });
});

describe("updateOrderInputsRequestSchema expectedVersion", () => {
  it("accepts the version the editor loaded", () => {
    expect(updateOrderInputsRequestSchema.safeParse({ notes: "x", expectedVersion: 2 }).success).toBe(true);
  });

  it("rejects a version below 1 or a fraction", () => {
    expect(updateOrderInputsRequestSchema.safeParse({ expectedVersion: 0 }).success).toBe(false);
    expect(updateOrderInputsRequestSchema.safeParse({ expectedVersion: 1.5 }).success).toBe(false);
  });
});
