import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../../test/helpers/fixtures";
import { checkOrderTotals } from "./order-totals";
import { parseOrder } from "./order-parser";

describe("checkOrderTotals", () => {
  it("returns null when lines + shipping - discount equals the total paid", () => {
    const { order } = parseOrder(loadOrderBody());
    expect(checkOrderTotals(order)).toBeNull(); // 23270 + 2200 - 100 = 25370
  });

  it("reports expected and actual (and does not throw) when a line is 50 fen off", () => {
    const { order } = parseOrder(loadOrderBody());
    const first = order.lines[0]!;
    const changed = { ...order, lines: [{ ...first, lineTotalFen: first.lineTotalFen + 50 }, ...order.lines.slice(1)] };
    expect(checkOrderTotals(changed)).toEqual({ expectedFen: 25420, actualFen: 25370 });
  });
});
