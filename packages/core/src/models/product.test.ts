import { describe, expect, it } from "vitest";
import { productSchema } from "./product";

const foundProduct = {
  productId: "product-1",
  name: "Test product",
  unit: "piece",
  minQuantity: 2,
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
      name: "",
      unit: "",
      minQuantity: 1,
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

  it("rejects a minQuantity that is 0, negative or has decimals", () => {
    for (const minQuantity of [0, -1, 1.5]) {
      expect(productSchema.safeParse({ ...foundProduct, minQuantity }).success).toBe(false);
    }
  });

  it("rejects a product without unit or minQuantity", () => {
    const { unit: _unit, ...withoutUnit } = foundProduct;
    const { minQuantity: _minQuantity, ...withoutMinQuantity } = foundProduct;
    expect(productSchema.safeParse(withoutUnit).success).toBe(false);
    expect(productSchema.safeParse(withoutMinQuantity).success).toBe(false);
  });

  it("rejects a product without productId", () => {
    const { productId: _productId, ...withoutProductId } = foundProduct;
    expect(productSchema.safeParse(withoutProductId).success).toBe(false);
  });
});
