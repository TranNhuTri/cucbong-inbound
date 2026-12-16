import { describe, expect, it } from "vitest";
import { seoContentViewSchema, updateSeoContentRequestSchema, updateSeoContentResponseSchema } from "./seo";

describe("updateSeoContentRequestSchema", () => {
  it("accepts a name only or a description only", () => {
    expect(updateSeoContentRequestSchema.safeParse({ name: "Tên mới" }).success).toBe(true);
    expect(updateSeoContentRequestSchema.safeParse({ description: "Mô tả mới" }).success).toBe(true);
  });

  it("rejects an empty object and a blank field", () => {
    expect(updateSeoContentRequestSchema.safeParse({}).success).toBe(false);
    expect(updateSeoContentRequestSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("enforces 120 and 3000 characters", () => {
    expect(updateSeoContentRequestSchema.safeParse({ name: "a".repeat(120) }).success).toBe(true);
    expect(updateSeoContentRequestSchema.safeParse({ name: "a".repeat(121) }).success).toBe(false);
    expect(updateSeoContentRequestSchema.safeParse({ description: "a".repeat(3000) }).success).toBe(true);
    expect(updateSeoContentRequestSchema.safeParse({ description: "a".repeat(3001) }).success).toBe(false);
  });

  it("is strict: no status or version", () => {
    expect(updateSeoContentRequestSchema.safeParse({ name: "x", status: "approved" }).success).toBe(false);
    expect(updateSeoContentRequestSchema.safeParse({ name: "x", expectedVersion: 1 }).success).toBe(false);
  });
});

describe("seoContentViewSchema", () => {
  const view = { productId: "p1", name: "Tên", description: "Mô tả", updatedAt: "2026-12-16T08:00:00Z", warnings: ["bad_hashtags"] };

  it("is the content plus its computed warnings", () => {
    expect(seoContentViewSchema.safeParse(view).success).toBe(true);
    expect(seoContentViewSchema.safeParse({ ...view, warnings: ["unknown"] }).success).toBe(false);
    expect(seoContentViewSchema.safeParse({ ...view, status: "approved" }).success).toBe(false);
  });

  it("wraps into the update response", () => {
    expect(updateSeoContentResponseSchema.safeParse({ seo: view }).success).toBe(true);
  });
});
