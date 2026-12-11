import { describe, expect, expectTypeOf, it } from "vitest";
import { orderLineSchema, orderSchema, type Order, type OrderLine } from "./order";

const validLine = {
  lineId: "line-1",
  productId: "product-1",
  name: "Test product",
  variant: "Red / M",
  unitPriceFen: 1200,
  lineTotalFen: 2400,
  quantity: 2,
  imageUrl: "https://cbu01.alicdn.com/img/test.jpg",
};

const validOrder = {
  orderId: "order-1",
  sellerName: "Test seller",
  createdAt: "2026-12-10T08:00:00Z",
  paidAt: "2026-12-11T10:00:00Z",
  trackingNumber: "SF0001",
  shippingFeeFen: 2200,
  discountFen: 100,
  totalPaidFen: 25370,
  lines: [validLine],
};

describe("orderLineSchema", () => {
  it("accepts a valid line", () => {
    expect(orderLineSchema.safeParse(validLine).success).toBe(true);
  });

  it("rejects a line without lineId or productId", () => {
    const { lineId: _lineId, ...withoutLineId } = validLine;
    const { productId: _productId, ...withoutProductId } = validLine;
    expect(orderLineSchema.safeParse(withoutLineId).success).toBe(false);
    expect(orderLineSchema.safeParse(withoutProductId).success).toBe(false);
  });

  it("rejects quantity of 0, negative or with decimals", () => {
    for (const quantity of [0, -1, 1.5]) {
      expect(orderLineSchema.safeParse({ ...validLine, quantity }).success).toBe(false);
    }
  });

  it("rejects a negative price", () => {
    expect(orderLineSchema.safeParse({ ...validLine, unitPriceFen: -1 }).success).toBe(false);
  });

  it("rejects an imageUrl that is not a full URL", () => {
    // 1688 sends "//cbu01..."; the parser must add "https:" before it reaches the schema.
    const result = orderLineSchema.safeParse({ ...validLine, imageUrl: "//cbu01.alicdn.com/img/test.jpg" });
    expect(result.success).toBe(false);
  });
});

describe("orderSchema", () => {
  it("accepts a valid order", () => {
    expect(orderSchema.safeParse(validOrder).success).toBe(true);
  });

  it("rejects an order without orderId", () => {
    const { orderId: _orderId, ...withoutOrderId } = validOrder;
    expect(orderSchema.safeParse(withoutOrderId).success).toBe(false);
  });

  it("rejects an order with no lines", () => {
    expect(orderSchema.safeParse({ ...validOrder, lines: [] }).success).toBe(false);
  });

  it("accepts an order without trackingNumber", () => {
    const { trackingNumber: _trackingNumber, ...withoutTracking } = validOrder;
    expect(orderSchema.safeParse(withoutTracking).success).toBe(true);
  });

  it("rejects a negative shipping fee, discount or total", () => {
    expect(orderSchema.safeParse({ ...validOrder, shippingFeeFen: -1 }).success).toBe(false);
    expect(orderSchema.safeParse({ ...validOrder, discountFen: -1 }).success).toBe(false);
    expect(orderSchema.safeParse({ ...validOrder, totalPaidFen: -1 }).success).toBe(false);
  });

  it("rejects an order without createdAt, or with a createdAt that is not a valid date", () => {
    const { createdAt: _createdAt, ...withoutCreatedAt } = validOrder;
    expect(orderSchema.safeParse(withoutCreatedAt).success).toBe(false);
    expect(orderSchema.safeParse({ ...validOrder, createdAt: "2026-12-10 08:00:00" }).success).toBe(false);
  });

  it("accepts an order without sellerName", () => {
    const { sellerName: _sellerName, ...withoutSeller } = validOrder;
    expect(orderSchema.safeParse(withoutSeller).success).toBe(true);
  });

  it("rejects a paidAt that is not a valid date", () => {
    expect(orderSchema.safeParse({ ...validOrder, paidAt: "2026-12-11 10:00:00" }).success).toBe(false);
    expect(orderSchema.safeParse({ ...validOrder, paidAt: "yesterday" }).success).toBe(false);
  });
});

describe("types inferred from the schemas", () => {
  it("Order.lines is a list of OrderLine", () => {
    expectTypeOf<Order["lines"]>().toEqualTypeOf<OrderLine[]>();
  });
});
