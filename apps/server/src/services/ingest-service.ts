import type { IngestRequest, IngestResponse } from "@cucbong/core";
import type { Repository } from "../db/repository";
import { parseOrder } from "../parsers/1688/order-parser";
import { checkOrderTotals } from "../parsers/1688/order-totals";
import { buildProducts } from "../parsers/1688/product-merge";
import { ParseError } from "../parsers/1688/parse-error";
import { redactOrderPayload } from "../parsers/1688/redact-order-payload";
import { parseSnapshot } from "../parsers/1688/snapshot-parser";

// The raw payload is stored first, so a parser fix can re-read it later without reopening 1688.
// Orders lose their contact fields before they are stored; snapshots carry no buyer data.
async function keepRaw(repo: Repository, request: IngestRequest, externalId: string): Promise<void> {
  const rawData = request.type === "order" ? redactOrderPayload(request.rawData) : request.rawData;
  await repo.saveRawPayload({ type: request.type, externalId, rawData, pageUrl: request.pageUrl, receivedAt: request.receivedAt });
}

async function ingestOrder(repo: Repository, request: IngestRequest, actorId: string | undefined): Promise<IngestResponse> {
  let parsed;
  try {
    parsed = parseOrder(request.rawData);
  } catch (error) {
    if (error instanceof ParseError) await keepRaw(repo, request, `unparsed-${request.receivedAt}`);
    throw error;
  }
  const { order, unreadableFields } = parsed;
  await keepRaw(repo, request, order.orderId);
  await repo.saveOrder(order, unreadableFields, actorId === undefined ? {} : { actorId });

  const products = buildProducts(order, []);
  await repo.saveProducts(products);

  // One snapshot tab per product that has none yet; the first line of the product builds the link.
  const targets = [];
  for (const product of products) {
    if ((await repo.getProduct(product.productId))?.snapshotStatus === "found") continue;
    const line = order.lines.find((candidate) => candidate.productId === product.productId);
    if (line) targets.push({ productId: product.productId, entryId: line.lineId });
  }

  return {
    type: "order",
    orderId: order.orderId,
    lineCount: order.lines.length,
    warnings: { missingFields: unreadableFields, totalMismatch: checkOrderTotals(order) },
    snapshotTargets: targets,
  };
}

async function ingestSnapshot(repo: Repository, request: IngestRequest): Promise<IngestResponse> {
  let parsed;
  try {
    parsed = parseSnapshot(request.rawData);
  } catch (error) {
    if (error instanceof ParseError) await keepRaw(repo, request, `unparsed-${request.receivedAt}`);
    throw error;
  }
  await keepRaw(repo, request, parsed.product.productId);
  await repo.saveProducts([parsed.product]);
  return { type: "snapshot", productId: parsed.product.productId, missingFields: parsed.unreadableFields };
}

// actorId: the person whose extension sent it; recorded as who imported the order.
export function ingest(repo: Repository, request: IngestRequest, actorId?: string): Promise<IngestResponse> {
  return request.type === "order" ? ingestOrder(repo, request, actorId) : ingestSnapshot(repo, request);
}
