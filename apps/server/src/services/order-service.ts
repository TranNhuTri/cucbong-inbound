import type { OrderDetailResponse } from "@cucbong/core";
import type { Repository } from "../db/repository";
import { buildLineSnapshotPageUrl } from "../parsers/1688/links";
import { parseOrderPriceSummary } from "../parsers/1688/order-price-summary";
import { parseTrackingNumbers } from "../parsers/1688/tracking-numbers";
import { checkOrderTotals } from "../parsers/1688/order-totals";

export async function getOrderDetail(repo: Repository, orderId: string): Promise<OrderDetailResponse | undefined> {
  const stored = await repo.getOrder(orderId);
  if (!stored) return undefined;
  const rawData = await repo.getRawPayload("order", orderId);
  return {
    order: stored.order,
    products: stored.products,
    inputs: stored.inputs,
    meta: stored.meta,
    translations: stored.translations,
    warnings: { missingFields: stored.unreadableFields, totalMismatch: checkOrderTotals(stored.order) },
    trackingNumbers: parseTrackingNumbers(rawData),
    snapshotUrls: Object.fromEntries(stored.order.lines.map((line) => [line.lineId, buildLineSnapshotPageUrl(line.lineId)])),
    priceSummary: parseOrderPriceSummary(rawData),
  };
}
