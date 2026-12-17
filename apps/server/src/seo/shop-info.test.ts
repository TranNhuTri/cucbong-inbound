import { describe, expect, it } from "vitest";
import { appendShopInfo } from "./shop-info";

const block = "Đổi trả trong 7 ngày.\nMàu có thể lệch do ánh sáng.";

describe("appendShopInfo", () => {
  it("returns the description unchanged when there is no block", () => {
    expect(appendShopInfo("Mô tả.", undefined)).toBe("Mô tả.");
    expect(appendShopInfo("Mô tả.", "")).toBe("Mô tả.");
    expect(appendShopInfo("Mô tả.", "   \n ")).toBe("Mô tả.");
  });

  it("adds the block after one blank line", () => {
    expect(appendShopInfo("Mô tả.", block)).toBe(`Mô tả.\n\n${block}`);
  });

  it("does not leave extra blank lines when the description ends with spaces or newlines", () => {
    expect(appendShopInfo("Mô tả.\n\n  ", block)).toBe(`Mô tả.\n\n${block}`);
  });

  it("does not add the block twice when the AI already copied it", () => {
    const already = `Mô tả.\n\n${block}`;
    expect(appendShopInfo(already, block)).toBe(already);
  });

  it("ignores spaces around the block in the setting", () => {
    expect(appendShopInfo("Mô tả.", `  ${block}\n`)).toBe(`Mô tả.\n\n${block}`);
  });
});
