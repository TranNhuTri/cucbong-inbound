// The server decides which snapshot pages are needed (one per product without a snapshot) and
// returns them; the extension no longer reads the order JSON.
export type { SnapshotTarget } from "@cucbong/core";

export function snapshotUrl(entryId: string): string {
  return `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=${encodeURIComponent(entryId)}`;
}
