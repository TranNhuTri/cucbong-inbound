import type { OrderLine } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { groupLinesByProduct } from "./group-lines";

const line = (lineId: string, productId: string, quantity: number, lineTotalFen: number) => ({ lineId, productId, quantity, lineTotalFen }) as OrderLine;

describe("groupLinesByProduct", () => {
  it("returns nothing for no lines", () => {
    expect(groupLinesByProduct([])).toEqual([]);
  });

  it("puts the variants of one product together, with their count and total quantity", () => {
    const lines = [line("a", "p1", 2, 200), line("b", "p1", 3, 300)];
    expect(groupLinesByProduct(lines)).toEqual([{ productId: "p1", lines, variantCount: 2, totalQuantity: 5, totalFen: 500 }]);
  });

  it("keeps products in the order they first appear, even when their lines are not next to each other", () => {
    const groups = groupLinesByProduct([line("a", "p1", 1, 10), line("b", "p2", 1, 10), line("c", "p1", 1, 10)]);
    expect(groups.map((group) => group.productId)).toEqual(["p1", "p2"]);
    expect(groups[0]?.lines.map((l) => l.lineId)).toEqual(["a", "c"]);
  });
});
