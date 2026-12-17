import { describe, expect, it } from "vitest";
import { checkSeoContent } from "./checks";

const goodName = "Kẹp tóc càng cua nhựa mờ nhiều màu phong cách Hàn Quốc cho nữ";
const goodDescription = "Kẹp tóc càng cua nhựa mờ, dùng búi tóc gọn gàng mỗi ngày.\n- Chất liệu: nhựa ABS\n- Kích thước: 9cm\n#kepcangcua #phukientoc #kepvuhan";
const block = "Đổi trả trong 7 ngày.";

const codes = (name: string, description: string, shopInfoBlock?: string) => {
  const result = checkSeoContent({ name, description }, shopInfoBlock);
  return { hard: result.hard.map((p) => p.code), soft: result.soft.map((p) => p.code) };
};

describe("good content", () => {
  it("has no problem", () => {
    expect(codes(goodName, goodDescription, block)).toEqual({ hard: [], soft: [] });
  });
});

describe("hard errors", () => {
  it("missing_field: an empty or blank name or description", () => {
    expect(codes("", goodDescription).hard).toContain("missing_field");
    expect(codes("   ", goodDescription).hard).toContain("missing_field");
    expect(codes(goodName, "").hard).toContain("missing_field");
    expect(codes(goodName, " \n ").hard).toContain("missing_field");
  });

  it("an empty name is only missing, not also too short", () => {
    expect(codes("", goodDescription).hard).toEqual(["missing_field"]);
  });

  it("contains_chinese: Han characters or CJK punctuation in the name or the description", () => {
    expect(codes(goodName + " 发夹", goodDescription).hard).toContain("contains_chinese");
    expect(codes(goodName, goodDescription + " 最好").hard).toContain("contains_chinese");
    expect(codes(goodName, goodDescription + "。").hard).toContain("contains_chinese");
    expect(codes(goodName, goodDescription).hard).not.toContain("contains_chinese");
  });

  it("name_too_long: 120 is fine, 121 is not, and the reason says how much to cut", () => {
    const at120 = "a".repeat(120);
    const at121 = "a".repeat(121);
    expect(codes(at120, goodDescription).hard).not.toContain("name_too_long");
    const result = checkSeoContent({ name: at121, description: goodDescription });
    expect(result.hard.map((p) => p.code)).toContain("name_too_long");
    const reason = result.hard.find((p) => p.code === "name_too_long")!.message;
    expect(reason).toContain("121");
    expect(reason).toContain("120");
    expect(reason).toContain("1");
  });

  it("name_too_long: the reason gives the excess (134 characters, remove 14)", () => {
    const reason = checkSeoContent({ name: "a".repeat(134), description: goodDescription }).hard.find((p) => p.code === "name_too_long")!.message;
    expect(reason).toContain("134");
    expect(reason).toContain("14");
  });

  it("name_too_short: 19 is too short, 20 is fine", () => {
    expect(codes("a".repeat(19), goodDescription).hard).toContain("name_too_short");
    expect(codes("a".repeat(20), goodDescription).hard).not.toContain("name_too_short");
  });

  it("description_too_long counts the shop info block: exactly 3000 is fine, 3001 is not", () => {
    const hashtags = "\n#a1 #a2 #a3";
    const body = (n: number) => "x".repeat(n - hashtags.length) + hashtags;
    const sep = 2; // the blank line between the description and the block
    const total = 3000 - block.length - sep;
    expect(codes(goodName, body(total), block).hard).not.toContain("description_too_long");
    expect(codes(goodName, body(total + 1), block).hard).toContain("description_too_long");
  });

  it("description_too_long without a block: 3000 is fine, 3001 is not", () => {
    const hashtags = "\n#a1 #a2 #a3";
    const body = (n: number) => "x".repeat(n - hashtags.length) + hashtags;
    expect(codes(goodName, body(3000)).hard).not.toContain("description_too_long");
    expect(codes(goodName, body(3001)).hard).toContain("description_too_long");
  });

  it("description_too_long reason mentions the block so the AI knows why", () => {
    const reason = checkSeoContent({ name: goodName, description: "x".repeat(2990) }, block).hard.find((p) => p.code === "description_too_long")!.message;
    expect(reason).toContain("3000");
  });

  it("does not count a block the description already contains twice", () => {
    const description = `${"x".repeat(2900)}\n#a1 #a2 #a3\n\n${block}`;
    expect(codes(goodName, description, block).hard).not.toContain("description_too_long");
  });

  it("counts accented letters once, whether the text is composed or decomposed", () => {
    const composed = "Ế".repeat(120);
    const decomposed = composed.normalize("NFD");
    expect(codes(composed, goodDescription).hard).not.toContain("name_too_long");
    expect(codes(decomposed, goodDescription).hard).not.toContain("name_too_long");
  });
});

describe("soft warnings", () => {
  it("banned_word: whole word, ignoring case and diacritics", () => {
    expect(codes(goodName + " nhái", goodDescription).soft).toContain("banned_word");
    expect(codes(goodName + " NHAI", goodDescription).soft).toContain("banned_word");
    expect(codes(goodName, goodDescription + "\nHàng Fake giá rẻ").soft).toContain("banned_word");
    expect(codes(goodName, goodDescription + "\nsản phẩm số 1 thị trường").soft).toContain("banned_word");
    expect(codes(goodName, goodDescription + "\nlựa chọn tốt nhất").soft).toContain("banned_word");
  });

  it("banned_word: does not fire inside a longer word", () => {
    expect(codes(goodName, goodDescription + "\nbestseller của shop").soft).not.toContain("banned_word");
    expect(codes(goodName, goodDescription).soft).not.toContain("banned_word");
  });

  it("banned_word: the shop info block is not checked", () => {
    expect(codes(goodName, goodDescription, "Hàng không nhái.").soft).not.toContain("banned_word");
  });

  it("bad_hashtags: 3 to 5 is fine, 2 and 6 are not", () => {
    const withTags = (n: number) => `Mô tả kẹp tóc.\n${Array.from({ length: n }, (_, i) => `#tag${i}`).join(" ")}`;
    expect(codes(goodName, withTags(2)).soft).toContain("bad_hashtags");
    expect(codes(goodName, withTags(3)).soft).not.toContain("bad_hashtags");
    expect(codes(goodName, withTags(5)).soft).not.toContain("bad_hashtags");
    expect(codes(goodName, withTags(6)).soft).toContain("bad_hashtags");
    expect(codes(goodName, "Mô tả không có hashtag.").soft).toContain("bad_hashtags");
  });

  it("bad_hashtags: repeating one hashtag does not count as several", () => {
    expect(codes(goodName, "Mô tả.\n#kep #kep #kep #kep").soft).toContain("bad_hashtags");
  });

  it("bad_hashtags: hashtags in the shop info block are not counted", () => {
    expect(codes(goodName, "Mô tả.\n#a1 #a2", "#shop1 #shop2 #shop3").soft).toContain("bad_hashtags");
  });

  it("keyword_stuffing: a word used twice is fine, three times is stuffing", () => {
    expect(codes("Kẹp tóc càng cua kẹp mái nhựa mờ cho nữ", goodDescription).soft).not.toContain("keyword_stuffing");
    expect(codes("Kẹp tóc càng cua kẹp mái kẹp nơ nhựa mờ cho nữ", goodDescription).soft).toContain("keyword_stuffing");
  });

  it("keyword_stuffing: short and common words do not count", () => {
    expect(codes("Kẹp tóc cho nữ và cho bé cho học sinh cho văn phòng", goodDescription).soft).not.toContain("keyword_stuffing");
  });

  it("bad_name_chars: emoji, decorative symbols and exclamation marks", () => {
    expect(codes("Kẹp tóc càng cua nhựa mờ nhiều màu 🎀", goodDescription).soft).toContain("bad_name_chars");
    expect(codes("Kẹp tóc càng cua nhựa mờ nhiều màu ★", goodDescription).soft).toContain("bad_name_chars");
    expect(codes("Kẹp tóc càng cua nhựa mờ nhiều màu!!!", goodDescription).soft).toContain("bad_name_chars");
  });

  it("bad_name_chars: letters, digits, spaces and - , . ( ) / + % are allowed", () => {
    expect(codes("Kẹp tóc càng cua 9cm (nhựa mờ), size 5-7 / combo 2+1 giảm 10%", goodDescription).soft).not.toContain("bad_name_chars");
  });

  it("bad_name_chars: an all-caps name", () => {
    expect(codes("KẸP TÓC CÀNG CUA NHỰA MỜ NHIỀU MÀU", goodDescription).soft).toContain("bad_name_chars");
  });

  it("bad_name_chars: only the name is checked, not the description", () => {
    expect(codes(goodName, goodDescription + " 🎀 ★ !!!").soft).not.toContain("bad_name_chars");
  });

  it("a soft warning is never a hard error", () => {
    const result = checkSeoContent({ name: goodName + " nhái", description: "Mô tả." });
    expect(result.hard).toEqual([]);
    expect(result.soft.length).toBeGreaterThan(0);
  });
});

describe("result shape", () => {
  it("lists several problems at once, each code once, with a message", () => {
    const result = checkSeoContent({ name: "a".repeat(130) + " 发", description: "ngắn" });
    const all = [...result.hard, ...result.soft];
    expect(result.hard.map((p) => p.code)).toEqual(expect.arrayContaining(["name_too_long", "contains_chinese"]));
    expect(new Set(all.map((p) => p.code)).size).toBe(all.length);
    for (const problem of all) expect(problem.message.length).toBeGreaterThan(0);
  });

  it("does not change the input", () => {
    const content = { name: goodName, description: goodDescription };
    const copy = { ...content };
    checkSeoContent(content, block);
    expect(content).toEqual(copy);
  });
});
