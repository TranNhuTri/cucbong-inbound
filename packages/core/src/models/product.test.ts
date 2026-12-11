import { describe, expect, it } from "vitest";
import { productSchema } from "./product";

const foundProduct = {
  productId: "product-1",
  name: "Test product",
  attributes: [{ name: "Material", value: "Cotton" }],
  priceTiers: [
    { start: 2, end: 9, priceFen: 1500 },
    { start: 10, end: 0, priceFen: 1200 },
  ],
  images: ["https://cbu01.alicdn.com/img/a.jpg"],
  categoryIds: ["1031910"],
  snapshotStatus: "found",
};

describe("productSchema", () => {
  it("accepts a product with a full snapshot", () => {
    expect(productSchema.safeParse(foundProduct).success).toBe(true);
  });

  it("accepts an open-ended price tier (end: 0)", () => {
    const openTier = { ...foundProduct, priceTiers: [{ start: 10, end: 0, priceFen: 1200 }] };
    expect(productSchema.safeParse(openTier).success).toBe(true);
  });

  it("accepts a product with snapshotStatus missing and empty attributes, tiers, images", () => {
    // One failed snapshot must never break the whole order.
    const missing = {
      productId: "product-2",
      name: "Name from the order",
      attributes: [],
      priceTiers: [],
      images: [],
      categoryIds: [],
      snapshotStatus: "missing",
    };
    expect(productSchema.safeParse(missing).success).toBe(true);
  });

  it("rejects an unknown snapshotStatus", () => {
    expect(productSchema.safeParse({ ...foundProduct, snapshotStatus: "pending" }).success).toBe(false);
  });

  it("rejects a product without productId", () => {
    const { productId: _productId, ...withoutProductId } = foundProduct;
    expect(productSchema.safeParse(withoutProductId).success).toBe(false);
  });
});
