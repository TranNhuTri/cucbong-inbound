import type { Order } from "@cucbong/core";

interface TotalMismatch {
  expectedFen: number;
  actualFen: number;
}

// Report only: a mismatch is shown as a warning (US-1.4), it never blocks the import.
export function checkOrderTotals(order: Order): TotalMismatch | null {
  const linesFen = order.lines.reduce((sum, line) => sum + line.lineTotalFen, 0);
  const expectedFen = linesFen + order.shippingFeeFen - order.discountFen;
  return expectedFen === order.totalPaidFen ? null : { expectedFen, actualFen: order.totalPaidFen };
}
