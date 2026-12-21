import type { OrderLine } from "@cucbong/core";

export interface ProductLines {
  productId: string;
  // The variants of this product, in the order they appear in the order.
  lines: OrderLine[];
  variantCount: number;
  totalQuantity: number;
  totalFen: number;
}

// One entry per product, in the order the products first appear. An order lists one line per variant.
export function groupLinesByProduct(lines: OrderLine[]): ProductLines[] {
  const groups = new Map<string, ProductLines>();
  for (const line of lines) {
    const group = groups.get(line.productId) ?? { productId: line.productId, lines: [], variantCount: 0, totalQuantity: 0, totalFen: 0 };
    group.lines.push(line);
    group.variantCount += 1;
    group.totalQuantity += line.quantity;
    group.totalFen += line.lineTotalFen;
    groups.set(line.productId, group);
  }
  return [...groups.values()];
}
