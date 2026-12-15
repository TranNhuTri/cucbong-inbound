export type ImageTarget =
  | { orderId: string; scope: "order" }
  | { entryId: string; scope: "product" | "order" };

export function imageActions(pageUrl: string): ImageTarget[] {
  if (!URL.canParse(pageUrl)) return [];
  const url = new URL(pageUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") return [];
  const page = url.host + url.pathname;
  if (page === "air.1688.com/app/ctf-page/trade-order-detail/index.html") {
    const orderId = url.searchParams.get("orderId");
    return orderId && /^\d+$/.test(orderId) ? [{ orderId, scope: "order" }] : [];
  }
  if (page === "air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html" || page === "trade.1688.com/order/offer_snapshot.htm") {
    const entryId = url.searchParams.get("order_entry_id");
    if (entryId && /^\d+$/.test(entryId)) return [{ entryId, scope: "product" }, { entryId, scope: "order" }];
  }
  return [];
}

export function imagePlanPath(target: ImageTarget): string {
  return "orderId" in target
    ? `/api/orders/${encodeURIComponent(target.orderId)}/image-plan`
    : `/api/image-plan?entryId=${encodeURIComponent(target.entryId)}&scope=${target.scope}`;
}
