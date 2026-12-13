function requireId(id: string, label: string): string {
  if (id === "") throw new Error(`${label} must not be empty`);
  return id;
}

// The snapshot link is not an API field: 1688 builds it from the order entry id.
export function buildSnapshotUrl(entryId: string): string {
  return `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=${requireId(entryId, "entryId")}`;
}

// The snapshot page the user sees on 1688 for one order line (the extension opens buildSnapshotUrl instead).
export function buildLineSnapshotPageUrl(entryId: string): string {
  return `https://air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html?order_entry_id=${requireId(entryId, "entryId")}&spm=a360q.8728381.link-oneline-link-btn`;
}

// The order detail page on 1688 (the page the user opens from "my orders").
export function buildOrderUrl(orderId: string): string {
  return `https://air.1688.com/app/ctf-page/trade-order-detail/index.html?orderId=${requireId(orderId, "orderId")}&spm=a360q.8274423%2Fnew.topbar.orderdetails`;
}

// Assumed format, not verified yet (P0-FINDINGS). Kept in one place so it is easy to fix.
export function buildProductUrl(productId: string): string {
  return `https://detail.1688.com/offer/${requireId(productId, "productId")}.html`;
}
