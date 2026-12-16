import { describe, expect, it } from "vitest";
import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS } from "../mcp/limits";
import { seoContentSchema, seoWarningCodeSchema } from "./seo-content";

const valid = {
  productId: "7788990011",
  name: "Bút gel đen ngòi 0.5mm hộp 12 cây",
  description: "Bút gel mực đen, ngòi 0.5mm, viết êm.\n#butgel #vanphongpham #butmuc",
  updatedAt: "2026-12-16T08:00:00Z",
};

describe("seoContentSchema", () => {
  it("accepts a valid item with only the two SEO attributes", () => {
    expect(seoContentSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an empty or blank name and description", () => {
    expect(seoContentSchema.safeParse({ ...valid, name: "" }).success).toBe(false);
    expect(seoContentSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
    expect(seoContentSchema.safeParse({ ...valid, description: "" }).success).toBe(false);
  });

  it("allows exactly 120 characters in the name and 3000 in the description, not one more", () => {
    expect(MAX_NAME_CHARS).toBe(120);
    expect(MAX_DESCRIPTION_CHARS).toBe(3000);
    expect(seoContentSchema.safeParse({ ...valid, name: "a".repeat(120) }).success).toBe(true);
    expect(seoContentSchema.safeParse({ ...valid, name: "a".repeat(121) }).success).toBe(false);
    expect(seoContentSchema.safeParse({ ...valid, description: "a".repeat(3000) }).success).toBe(true);
    expect(seoContentSchema.safeParse({ ...valid, description: "a".repeat(3001) }).success).toBe(false);
  });

  it("rejects a non-ISO date and a missing productId", () => {
    expect(seoContentSchema.safeParse({ ...valid, updatedAt: "yesterday" }).success).toBe(false);
    expect(seoContentSchema.safeParse({ ...valid, productId: "" }).success).toBe(false);
  });

  it("is strict: no status, category, keywords or author", () => {
    for (const extra of [{ status: "approved" }, { category: "gifts" }, { keywords: ["a"] }, { createdBy: "u1" }, { client: "claude" }]) {
      expect(seoContentSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
    }
  });
});

describe("seoWarningCodeSchema", () => {
  it("knows the six warning codes and nothing else", () => {
    for (const code of ["contains_chinese", "name_too_long", "description_too_long", "banned_word", "bad_hashtags", "missing_field"]) {
      expect(seoWarningCodeSchema.safeParse(code).success).toBe(true);
    }
    expect(seoWarningCodeSchema.safeParse("other").success).toBe(false);
  });
});
