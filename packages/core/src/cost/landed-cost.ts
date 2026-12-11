import type { Order } from "../models/order";

export interface CostSettings {
  exchangeRate: number; // VND per 1 CNY
  warehouseFeeVnd: number;
  profitMargin: number; // ratio: 0.3 = 30%
}

export interface LineCost {
  lineId: string;
  goodsVnd: number;
  feeVnd: number;
  landedTotalVnd: number;
  landedUnitVnd: number;
  suggestedPriceVnd: number;
}

export interface OrderCost {
  totalFeeVnd: number;
  lines: LineCost[];
}

// Splits `total` by weight in whole VND so the parts add up to `total` exactly (largest remainder).
function allocate(total: number, weights: number[]): number[] {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum === 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / weightSum);
  const shares = exact.map(Math.floor);
  let left = total - shares.reduce((sum, share) => sum + share, 0);
  const byRemainder = exact.map((value, index) => ({ index, remainder: value - Math.floor(value) })).sort((a, b) => b.remainder - a.remainder);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    shares[index] = (shares[index] ?? 0) + 1;
    left -= 1;
  }
  return shares;
}

// Fees (domestic shipping minus the order discount, plus the warehouse fee) are shared by line value.
// The Excel file uses the same formulas, so both give the same numbers.
export function calculateLandedCost(order: Order, settings: CostSettings): OrderCost {
  const chinaFeesFen = Math.max(0, order.shippingFeeFen - order.discountFen);
  const totalFeeVnd = Math.round((chinaFeesFen * settings.exchangeRate) / 100) + settings.warehouseFeeVnd;
  const feeShares = allocate(totalFeeVnd, order.lines.map((line) => line.lineTotalFen));

  const lines = order.lines.map((line, index): LineCost => {
    const goodsVnd = Math.round((line.lineTotalFen * settings.exchangeRate) / 100);
    const feeVnd = feeShares[index] ?? 0;
    const landedTotalVnd = goodsVnd + feeVnd;
    const landedUnitVnd = Math.round(landedTotalVnd / line.quantity);
    const suggestedPriceVnd = Math.ceil((landedUnitVnd * (1 + settings.profitMargin)) / 100) * 100;
    return { lineId: line.lineId, goodsVnd, feeVnd, landedTotalVnd, landedUnitVnd, suggestedPriceVnd };
  });
  return { totalFeeVnd, lines };
}
