import type { Order, Product } from "@cucbong/core";
import { imagePlanResponseSchema } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { buildImagePlan, folderName } from "./image-plan";

function line(lineId: string, productId: string, name: string, imageUrl: string): Order["lines"][number] {
  return { lineId, productId, name, variant: "v", unitPriceFen: 100, quantity: 1, lineTotalFen: 100, imageUrl };
}
function product(productId: string, name: string, images: string[]): Product {
  return { productId, name, unit: "", minQuantity: 1, attributes: [], priceTiers: [], images, categoryIds: [], snapshotStatus: "found" };
}

const order: Order = {
  orderId: "o1",
  createdAt: "2026-12-10T08:00:00Z",
  paidAt: "2026-12-11T10:00:00Z",
  shippingFeeFen: 0,
  discountFen: 0,
  totalPaidFen: 200,
  lines: [line("l1", "pA", "线名A", "https://x.test/a.jpg"), line("l2", "pB", "线名B", "https://x.test/b.jpg"), line("l3", "pA", "线名A", "https://x.test/a.jpg")],
};

describe("folderName", () => {
  it("is a two-digit number, a dash and the name", () => {
    expect(folderName(0, "毛绒玩具")).toBe("01 - 毛绒玩具");
    expect(folderName(11, "Toy")).toBe("12 - Toy");
  });

  it("removes characters Windows forbids and collapses spaces", () => {
    expect(folderName(0, 'a/b\\c:d*e?f"g<h>i|j   k')).toBe("01 - abcdefghij k");
  });

  it("cuts a long name to 60 characters without splitting a Chinese character", () => {
    const name = folderName(0, "毛".repeat(100));
    expect([...name.replace("01 - ", "")]).toHaveLength(60);
  });

  it("never ends with a dot or space, and never leaves the name empty", () => {
    expect(folderName(0, "name. . ")).toBe("01 - name");
    expect(folderName(0, "///")).toBe("01 - san pham");
  });
});

describe("buildImagePlan", () => {
  const products = [product("pA", "产品A", ["https://x.test/a1.jpg"]), product("pB", "", ["https://x.test/b1.jpg"])];

  it("makes one numbered folder per product in order-line order, and passes the response schema", () => {
    const plan = buildImagePlan(order, products, new Map());
    expect(() => imagePlanResponseSchema.parse(plan)).not.toThrow();
    expect(plan?.folders.map((folder) => folder.folder)).toEqual(["01 - 产品A", "02 - 线名B"]);
    expect(plan?.folders[0]?.imageUrls).toEqual(["https://x.test/a1.jpg"]);
  });

  it("uses the order line's name when the product has no name yet", () => {
    expect(buildImagePlan(order, products, new Map())?.folders[1]?.folder).toBe("02 - 线名B");
  });

  it("returns one folder for one product but keeps its number from the whole order", () => {
    const plan = buildImagePlan(order, products, new Map(), "pB");
    expect(plan?.folders.map((folder) => folder.folder)).toEqual(["02 - 线名B"]);
  });

  it("returns undefined for a product that is not in the order", () => {
    expect(buildImagePlan(order, products, new Map(), "nope")).toBeUndefined();
  });
});
