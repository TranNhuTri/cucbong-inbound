// The one place the extension reads the order JSON: it must know which snapshot pages to open.
// Everything else stays raw for the server parser (PROJECT-STRUCTURE.md §1).
export interface SnapshotTarget {
  /** `orderEntries[].id`: builds the snapshot link. */
  entryId: string;
  /** `orderEntries[].sourceId`: the product; one snapshot per product is enough. */
  sourceId: string;
}

export function snapshotUrl(entryId: string): string {
  return `https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=${encodeURIComponent(entryId)}`;
}

/** One target per distinct product (a 32-line order had only 9 products), in order of appearance. */
export function pickSnapshotTargets(orderBody: string): SnapshotTarget[] {
  const entries = (parseJson(orderBody) as OrderShape)?.data?.model?.orderEntries;
  if (!Array.isArray(entries)) return [];
  const seen = new Set<string>();
  const targets: SnapshotTarget[] = [];
  for (const e of entries) {
    const entryId = idText(e?.id);
    const sourceId = idText(e?.sourceId);
    if (!entryId || !sourceId || seen.has(sourceId)) continue;
    seen.add(sourceId);
    targets.push({ entryId, sourceId });
  }
  return targets;
}

interface OrderShape {
  data?: { model?: { orderEntries?: { id?: unknown; sourceId?: unknown }[] } };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Ids are strings in the order API (confirmed); anything else is ignored, never rounded. */
function idText(value: unknown): string {
  return typeof value === "string" ? value : "";
}
