import { describe, expect, it } from "vitest";
import type { Order } from "../models/order";
import { calculateLandedCost } from "./landed-cost";

function line(lineId: string, lineTotalFen: number, quantity: number): Order["lines"][number] {
  return {
    lineId,
    productId: `p-${lineId}`,
    name: "x",
    variant: "",
    unitPriceFen: lineTotalFen / quantity,
    lineTotalFen,
    quantity,
    imageUrl: "https://a.test/i.jpg",
  };
}

function order(lines: Order["lines"], shippingFeeFen = 0, discountFen = 0): Order {
  const goods = lines.reduce((sum, l) => sum + l.lineTotalFen, 0);
  return {
    orderId: "o1",
    createdAt: "2026-12-10T08:00:00Z",
    paidAt: "2026-12-11T10:00:00Z",
    shippingFeeFen,
    discountFen,
    totalPaidFen: goods + shippingFeeFen - discountFen,
    lines,
  };
}

describe("calculateLandedCost", () => {
  it("converts CNY to VND at the exchange rate when there are no fees", () => {
    const result = calculateLandedCost(order([line("a", 1000, 2)]), { exchangeRate: 3600, warehouseFeeVnd: 0, profitMargin: 0 });
    // 10.00 CNY x 3600 = 36000 VND for 2 pieces
    expect(result.lines[0]).toMatchObject({ goodsVnd: 36000, feeVnd: 0, landedTotalVnd: 36000, landedUnitVnd: 18000 });
  });

  it("shares shipping and warehouse fee by line value", () => {
    const result = calculateLandedCost(order([line("a", 3000, 1), line("b", 1000, 1)], 400), {
      exchangeRate: 3600,
      warehouseFeeVnd: 10000,
      profitMargin: 0,
    });
    // fees = 4 CNY x 3600 + 10000 = 24400; a gets 3/4, b gets 1/4
    expect(result.totalFeeVnd).toBe(24400);
    expect(result.lines.map((l) => l.feeVnd)).toEqual([18300, 6100]);
  });

  it("subtracts the order discount from the fees", () => {
    const result = calculateLandedCost(order([line("a", 1000, 1)], 500, 100), { exchangeRate: 3600, warehouseFeeVnd: 0, profitMargin: 0 });
    expect(result.totalFeeVnd).toBe(14400); // (5 - 1) CNY x 3600
  });

  it("allocations add up to the total fee exactly (largest remainder)", () => {
    const lines = [line("a", 1000, 1), line("b", 1000, 1), line("c", 1000, 1)];
    const result = calculateLandedCost(order(lines), { exchangeRate: 3600, warehouseFeeVnd: 100, profitMargin: 0 });
    expect(result.lines.reduce((sum, l) => sum + l.feeVnd, 0)).toBe(100);
    expect(result.lines.map((l) => l.feeVnd).sort()).toEqual([33, 33, 34]);
  });

  it("treats a missing warehouse fee as 0 and never goes below 0 fees", () => {
    const result = calculateLandedCost(order([line("a", 1000, 1)], 0, 500), { exchangeRate: 3600, warehouseFeeVnd: 0, profitMargin: 0 });
    expect(result.totalFeeVnd).toBe(0);
  });

  it("gives no fee share when every line is worth 0", () => {
    const result = calculateLandedCost(order([line("a", 0, 1)], 100), { exchangeRate: 3600, warehouseFeeVnd: 0, profitMargin: 0 });
    expect(result.lines[0]?.feeVnd).toBe(0);
  });

  it("suggests a price: landed unit cost plus the margin, rounded up to 100 VND", () => {
    const result = calculateLandedCost(order([line("a", 1000, 2)]), { exchangeRate: 3600, warehouseFeeVnd: 0, profitMargin: 0.3 });
    expect(result.lines[0]?.suggestedPriceVnd).toBe(23400); // 18000 x 1.3
  });
});
