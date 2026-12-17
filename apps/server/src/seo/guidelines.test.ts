import { describe, expect, it } from "vitest";
import { getSeoGuidelinesOutputSchema } from "@cucbong/core";
import { buildGuidelines } from "./guidelines";

describe("buildGuidelines", () => {
  it("returns the shape of the get_seo_guidelines output", () => {
    expect(getSeoGuidelinesOutputSchema.safeParse(buildGuidelines({})).success).toBe(true);
  });

  it("reports the limits from the shared constants", () => {
    const out = buildGuidelines({});
    expect(out.nameMaxLength).toBe(120);
    expect(out.descriptionMaxLength).toBe(3000);
  });

  it("states the required rules (wording is tuned in T8, only the rules are checked)", () => {
    const text = buildGuidelines({}).text;
    for (const needle of ["120", "20", "3000", "hashtag", "bịa", "overwrite", "3 lần"]) {
      expect(text).toContain(needle);
    }
  });

  it("tells the AI that the shop info block is added by the system and must not be written", () => {
    expect(buildGuidelines({ shopInfoBlock: "Đổi trả 7 ngày." }).text.toLowerCase()).toContain("hệ thống");
  });

  it("never contains the shop info block itself", () => {
    const text = buildGuidelines({ shopInfoBlock: "ĐỔI-TRẢ-ĐẶC-BIỆT-XYZ" }).text;
    expect(text).not.toContain("ĐỔI-TRẢ-ĐẶC-BIỆT-XYZ");
  });

  it("gives the whole 3000 as the budget without a block", () => {
    expect(buildGuidelines({}).text).toContain("3000");
  });

  it("subtracts the block and the blank line from the description budget", () => {
    const block = "a".repeat(400);
    const text = buildGuidelines({ shopInfoBlock: block }).text;
    expect(text).toContain(String(3000 - 400 - 2));
  });

  it("ignores a blank block", () => {
    expect(buildGuidelines({ shopInfoBlock: "   " }).text).toEqual(buildGuidelines({}).text);
  });

  it("includes the priority keywords when the shop set them", () => {
    const text = buildGuidelines({ priorityKeywords: "kẹp càng cua\nbờm tóc Hàn Quốc" }).text;
    expect(text).toContain("kẹp càng cua");
    expect(text).toContain("bờm tóc Hàn Quốc");
  });

  it("has no priority keywords section when there are none", () => {
    const without = buildGuidelines({}).text;
    expect(buildGuidelines({ priorityKeywords: "  " }).text).toEqual(without);
    expect(without).not.toContain("Từ khóa ưu tiên");
  });

  it("has a hint for product types", () => {
    const text = buildGuidelines({}).text.toLowerCase();
    expect(text).toContain("phụ kiện tóc");
  });

  it("admits that the AI does not know real search volume", () => {
    expect(buildGuidelines({}).text).toContain("lượt tìm kiếm");
  });

  it("is deterministic", () => {
    const input = { shopInfoBlock: "x", priorityKeywords: "y" };
    expect(buildGuidelines(input)).toEqual(buildGuidelines(input));
  });
});
