import { orderSchema } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { loadExpectedOrder, loadOrderBody } from "../../../test/helpers/fixtures";
import { parseOrder } from "./order-parser";
import { ParseError } from "./parse-error";

describe("parseOrder on the order-1 fixture", () => {
  const expected = loadExpectedOrder();
  const { order, unreadableFields } = parseOrder(loadOrderBody());

  it("reads the order-level fields", () => {
    const { lines: _lines, ...header } = order;
    expect(header).toEqual(expected.order);
  });

  it("converts China time (UTC+8) to UTC", () => {
    expect(order.createdAt).toBe("2024-12-31T18:00:00Z");
    expect(order.paidAt).toBe("2024-12-31T20:00:00Z");
  });

  it("uses allPromotionFee as the discount and keeps money in fen", () => {
    expect(order.discountFen).toBe(100);
    expect(order.shippingFeeFen).toBe(2200);
    expect(order.totalPaidFen).toBe(25370);
  });

  it("reads all 32 lines in the same order as the fixture", () => {
    expect(order.lines).toHaveLength(expected.lineCount);
    for (const [index, line] of Object.entries(expected.sampleLines)) {
      expect(order.lines[Number(index)]).toEqual(line);
    }
  });

  it("passes the core orderSchema and reports no unreadable fields", () => {
    expect(orderSchema.safeParse(order).success).toBe(true);
    expect(unreadableFields).toEqual([]);
  });

  it("finds 9 different products in the 32 lines", () => {
    expect(new Set(order.lines.map((line) => line.productId)).size).toBe(expected.productCount);
  });
});

describe("parseOrder line details", () => {
  it("turns a quantity like 10.0 into the number 10", () => {
    const body = loadOrderBody();
    body.data.model.orderEntries[0]!.quantity = "10.0";
    expect(parseOrder(body).order.lines[0]?.quantity).toBe(10);
  });

  it("adds https: to an image URL that starts with //", () => {
    const body = loadOrderBody();
    body.data.model.orderEntries[0]!.imageUrl = "//cbu01.alicdn.com/img/a.jpg";
    expect(parseOrder(body).order.lines[0]?.imageUrl).toBe("https://cbu01.alicdn.com/img/a.jpg");
  });

  it("joins several variant items as name: value, name: value", () => {
    const body = loadOrderBody();
    body.data.model.orderEntries[0]!.specInfoModel = {
      specItems: [
        { specName: "Color", specValue: "Red" },
        { specName: "Size", specValue: "M" },
      ],
    };
    expect(parseOrder(body).order.lines[0]?.variant).toBe("Color: Red, Size: M");
  });

  it("gives an empty variant, without a warning, when the line has no variant items", () => {
    const body = loadOrderBody();
    body.data.model.orderEntries[0]!.specInfoModel = { specItems: [] };
    const result = parseOrder(body);
    expect(result.order.lines[0]?.variant).toBe("");
    expect(result.unreadableFields).toEqual([]);
  });
});

describe("parseOrder with missing data", () => {
  it("leaves out trackingNumber, without a warning, when billNo is missing", () => {
    const body = loadOrderBody();
    delete body.data.model.logistics.billNo;
    const result = parseOrder(body);
    expect(result.order.trackingNumber).toBeUndefined();
    expect(result.unreadableFields).toEqual([]);
  });

  it("uses a discount of 0 and reports allPromotionFee when it is missing", () => {
    const body = loadOrderBody();
    delete body.data.model.allPromotionFee;
    const result = parseOrder(body);
    expect(result.order.discountFen).toBe(0);
    expect(result.unreadableFields).toContain("allPromotionFee");
  });

  it("uses a shipping fee of 0 and reports carriage when it is missing", () => {
    const body = loadOrderBody();
    delete body.data.model.carriage;
    const result = parseOrder(body);
    expect(result.order.shippingFeeFen).toBe(0);
    expect(result.unreadableFields).toContain("carriage");
  });

  it("works out totalPaidFen and reports sumPayment when it is missing", () => {
    const body = loadOrderBody();
    delete body.data.model.sumPayment;
    const result = parseOrder(body);
    expect(result.order.totalPaidFen).toBe(25370); // 23270 + 2200 - 100
    expect(result.unreadableFields).toContain("sumPayment");
  });

  it("skips a line without sourceId or price, reports it, and keeps the other lines", () => {
    const body = loadOrderBody();
    delete body.data.model.orderEntries[0]!.sourceId;
    delete body.data.model.orderEntries[1]!.price;
    const result = parseOrder(body);
    expect(result.order.lines).toHaveLength(30);
    expect(result.unreadableFields).toEqual(expect.arrayContaining(["orderEntries[0].sourceId", "orderEntries[1].price"]));
  });

  it("throws ParseError when no line can be read", () => {
    const body = loadOrderBody();
    for (const entry of body.data.model.orderEntries) delete entry.sourceId;
    expect(() => parseOrder(body)).toThrow(ParseError);
  });
});

describe("parseOrder with wrong input", () => {
  it("throws ParseError when data.model is missing", () => {
    expect(() => parseOrder({ data: {} })).toThrow(ParseError);
    expect(() => parseOrder({})).toThrow(ParseError);
  });

  it("throws ParseError when the input is text, a list or null", () => {
    for (const input of ["text", [1, 2], null]) {
      expect(() => parseOrder(input)).toThrow(ParseError);
    }
  });

  it("does not change its input, and gives the same result twice", () => {
    const body = loadOrderBody();
    const before = structuredClone(body);
    const first = parseOrder(body);
    expect(body).toEqual(before);
    expect(parseOrder(body)).toEqual(first);
  });
});
