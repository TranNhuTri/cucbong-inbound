import { describe, expect, it } from "vitest";
import { imagePlanResponseSchema } from "./image-plan";

const folder = { folder: "01 - 测试商品", productId: "p1", imageUrls: ["https://cbu01.alicdn.com/a.jpg"] };

describe("imagePlanResponseSchema", () => {
  it("accepts numbered folders with image URLs", () => {
    expect(imagePlanResponseSchema.safeParse({ orderId: "o1", folders: [folder] }).success).toBe(true);
  });

  it("requires the two-digit number prefix so folders keep the order-line order", () => {
    expect(imagePlanResponseSchema.safeParse({ orderId: "o1", folders: [{ ...folder, folder: "1" }] }).success).toBe(false);
    expect(imagePlanResponseSchema.safeParse({ orderId: "o1", folders: [{ ...folder, folder: "测试商品" }] }).success).toBe(false);
  });

  it("rejects a folder name with path separators", () => {
    expect(imagePlanResponseSchema.safeParse({ orderId: "o1", folders: [{ ...folder, folder: "01 - a/../b" }] }).success).toBe(false);
  });

  it("rejects an image URL that is not a URL", () => {
    expect(imagePlanResponseSchema.safeParse({ orderId: "o1", folders: [{ ...folder, imageUrls: ["nope"] }] }).success).toBe(false);
  });
});
