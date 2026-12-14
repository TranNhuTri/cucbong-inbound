import { describe, expect, it } from "vitest";
import { healthResponseSchema, orderDetailResponseSchema, orderListResponseSchema } from "./responses";

const order = {
  orderId: "order-1",
  createdAt: "2026-12-10T08:00:00Z",
  paidAt: "2026-12-11T10:00:00Z",
  shippingFeeFen: 2200,
  discountFen: 100,
  totalPaidFen: 25370,
  lines: [
    {
      lineId: "line-1",
      productId: "product-1",
      name: "Test product",
      variant: "Red / M",
      unitPriceFen: 1200,
      lineTotalFen: 2400,
      quantity: 2,
      imageUrl: "https://cbu01.alicdn.com/img/test.jpg",
    },
  ],
};

const product = {
  productId: "product-1",
  name: "Test product",
  unit: "piece",
  minQuantity: 1,
  attributes: [],
  priceTiers: [],
  images: [],
  categoryIds: [],
  snapshotStatus: "missing",
};

const meta = { version: 3, importedBy: { userId: "u1", displayName: "Linh" }, updatedBy: null, updatedAt: "2026-12-14T08:00:00Z" };

describe("healthResponseSchema", () => {
  it("accepts ok with a version", () => {
    expect(healthResponseSchema.safeParse({ ok: true, version: "0.1.0" }).success).toBe(true);
  });

  it("rejects a missing version", () => {
    expect(healthResponseSchema.safeParse({ ok: true }).success).toBe(false);
  });
});

describe("orderListResponseSchema", () => {
  it("accepts an empty list", () => {
    expect(orderListResponseSchema.safeParse({ orders: [] }).success).toBe(true);
  });

  it("accepts a list of order summaries", () => {
    const summary = { orderId: "order-1", paidAt: "2026-12-11T10:00:00Z", lineCount: 9, totalPaidFen: 25370, meta };
    expect(orderListResponseSchema.safeParse({ orders: [summary] }).success).toBe(true);
  });
});

describe("orderDetailResponseSchema", () => {
  it("accepts an order with its products and warnings", () => {
    const response = {
      order,
      products: [product],
      meta,
      warnings: {
        missingFields: ["logistics.billNo"],
        totalMismatch: { expectedFen: 25370, actualFen: 25000 },
      },
    };
    expect(orderDetailResponseSchema.safeParse(response).success).toBe(true);
  });

  it("defaults warnings to empty when not given", () => {
    const result = orderDetailResponseSchema.parse({ order, products: [product], meta });
    expect(result.warnings).toEqual({ missingFields: [], totalMismatch: null });
  });
});

describe("orderDetailResponseSchema inputs and translations", () => {
  it("defaults inputs to nulls and translations to empty", () => {
    const result = orderDetailResponseSchema.parse({ order, products: [product], meta });
    expect(result.inputs).toEqual({ exchangeRate: null, warehouseFeeVnd: null, weightGrams: null, notes: null });
    expect(result.translations).toEqual({});
  });

  it("rejects an exchangeRate of 0 in inputs", () => {
    const inputs = { exchangeRate: 0, warehouseFeeVnd: null, weightGrams: null, notes: null };
    expect(orderDetailResponseSchema.safeParse({ order, products: [product], meta, inputs }).success).toBe(false);
  });
});

describe("orderMetaSchema (shared workspace: who and when)", () => {
  it("is required on the order list item and the order detail", () => {
    expect(orderDetailResponseSchema.safeParse({ order, products: [product] }).success).toBe(false);
    expect(orderDetailResponseSchema.safeParse({ order, products: [product], meta }).success).toBe(true);
    const summary = { orderId: "order-1", paidAt: "2026-12-11T10:00:00Z", lineCount: 9, totalPaidFen: 25370 };
    expect(orderListResponseSchema.safeParse({ orders: [summary] }).success).toBe(false);
    expect(orderListResponseSchema.safeParse({ orders: [{ ...summary, meta }] }).success).toBe(true);
  });

  it("rejects a version below 1", () => {
    expect(orderDetailResponseSchema.safeParse({ order, products: [product], meta: { ...meta, version: 0 } }).success).toBe(false);
  });
});
