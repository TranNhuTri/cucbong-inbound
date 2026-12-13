import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../../test/helpers/fixtures";
import { parseOrderPriceSummary } from "./order-price-summary";

describe("parseOrderPriceSummary", () => {
  it("reads the price entries at the bottom of the order from the order-1 fixture", () => {
    expect(parseOrderPriceSummary(loadOrderBody())).toEqual([
      { key: "goodsTotal", amountFen: 23270 },
      { key: "shipping", amountFen: 2200 },
      { key: "productPromotion", amountFen: 0 },
      { key: "shopPromotion", amountFen: 100 },
      { key: "plusPromotion", amountFen: 0 },
      { key: "wholesalePromotion", amountFen: 0 },
      { key: "bybtPromotion", amountFen: 0 },
      { key: "totalPaid", amountFen: 25370 },
    ]);
  });

  it("skips entries the response does not have", () => {
    const body = loadOrderBody();
    delete (body.data.model as Record<string, unknown>).carriage;
    expect(parseOrderPriceSummary(body).map((item) => item.key)).not.toContain("shipping");
  });

  it("returns an empty list when the response has no model", () => {
    expect(parseOrderPriceSummary({})).toEqual([]);
  });
});
