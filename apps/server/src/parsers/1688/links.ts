function requireId(id: string, label: string): string {
  if (id === "") throw new Error(`${label} must not be empty`);
  return id;
}

// The snapshot link is not an API field: 1688 builds it from the order entry id.
export function buildSnapshotUrl(entryId: string): string {
  return `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=${requireId(entryId, "entryId")}`;
}

// Assumed format, not verified yet (P0-FINDINGS). Kept in one place so it is easy to fix.
export function buildProductUrl(productId: string): string {
  return `https://detail.1688.com/offer/${requireId(productId, "productId")}.html`;
}
