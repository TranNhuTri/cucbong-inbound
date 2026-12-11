import type { OrderDetailResponse } from "@cucbong/core";
import type { Repository } from "../db/repository";
import { checkOrderTotals } from "../parsers/1688/order-totals";

export async function getOrderDetail(repo: Repository, orderId: string): Promise<OrderDetailResponse | undefined> {
  const stored = await repo.getOrder(orderId);
  if (!stored) return undefined;
  return {
    order: stored.order,
    products: stored.products,
    inputs: stored.inputs,
    translations: stored.translations,
    warnings: { missingFields: stored.unreadableFields, totalMismatch: checkOrderTotals(stored.order) },
  };
}
