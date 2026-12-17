import { describe, expect, it } from "vitest";
import { MAX_PRIORITY_KEYWORDS_CHARS, MIN_NAME_CHARS } from "../mcp/limits";
import { SEO_HARD_ERROR_CODES, SEO_SOFT_WARNING_CODES, seoWarningCodeSchema } from "./seo-content";

describe("warning codes added after the Shopee research (D13)", () => {
  it("knows the three new codes", () => {
    for (const code of ["name_too_short", "keyword_stuffing", "bad_name_chars"]) {
      expect(seoWarningCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("has nine codes in total", () => {
    expect(seoWarningCodeSchema.options).toHaveLength(9);
  });
});

describe("hard errors and soft warnings (D11)", () => {
  it("hard errors are what Shopee refuses", () => {
    expect([...SEO_HARD_ERROR_CODES].sort()).toEqual(
      ["contains_chinese", "description_too_long", "missing_field", "name_too_long", "name_too_short"].sort(),
    );
  });

  it("soft warnings are shop conventions and heuristics", () => {
    expect([...SEO_SOFT_WARNING_CODES].sort()).toEqual(["bad_hashtags", "bad_name_chars", "banned_word", "keyword_stuffing"].sort());
  });

  it("every code is exactly one of the two kinds", () => {
    const hard = new Set<string>(SEO_HARD_ERROR_CODES);
    const soft = new Set<string>(SEO_SOFT_WARNING_CODES);
    for (const code of seoWarningCodeSchema.options) {
      expect(hard.has(code) !== soft.has(code)).toBe(true);
    }
  });
});

describe("new limits", () => {
  it("has a minimum name length of 20 and a priority keywords cap of 2000", () => {
    expect(MIN_NAME_CHARS).toBe(20);
    expect(MAX_PRIORITY_KEYWORDS_CHARS).toBe(2000);
  });
});
