import type { Order, Product } from "@cucbong/core";

// A product whose snapshot could not be captured stays valid, so one failed snapshot never breaks the order.
function missingSnapshotProduct(productId: string): Product {
  return {
    productId,
    name: "",
    unit: "",
    minQuantity: 1,
    attributes: [],
    priceTiers: [],
    images: [],
    categoryIds: [],
    snapshotStatus: "missing",
  };
}

// One product per distinct productId of the order, in order of first appearance.
// Snapshots of products that are not in the order are ignored; a later snapshot replaces an earlier one.
export function buildProducts(order: Order, snapshotProducts: Product[]): Product[] {
  const snapshots = new Map(snapshotProducts.map((product) => [product.productId, product]));
  const productIds = new Set(order.lines.map((line) => line.productId));
  return [...productIds].map((productId) => snapshots.get(productId) ?? missingSnapshotProduct(productId));
}
