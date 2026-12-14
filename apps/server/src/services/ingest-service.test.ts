import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { openDatabase } from "../db/database";
import { createRepository, type Repository } from "../db/repository";
import { ingest } from "./ingest-service";

let repo: Repository;
beforeEach(async () => {
  repo = createRepository(await openDatabase(":memory:"));
});

function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keys);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, child]) => [key, ...keys(child)]);
  return [];
}

describe("ingest stores orders without contact details", () => {
  const request = () => ({ type: "order" as const, rawData: loadOrderBody() as Record<string, unknown>, pageUrl: "https://trade.1688.com/order", receivedAt: "2026-12-14T08:00:00Z" });

  it("the stored raw has no contact keys, but the order is parsed in full", async () => {
    const response = await ingest(repo, request());
    if (response.type !== "order") throw new Error("expected an order response");

    const raw = await repo.getRawPayload("order", response.orderId);
    expect(keys(raw).filter((key) => /mobile|phone|fullname|toarea|buyerLoginId|buyerMemberId/i.test(key))).toEqual([]);
    expect((await repo.getOrder(response.orderId))?.order.lines.length).toBe(response.lineCount);
  });

  it("also redacts a payload that failed to parse", async () => {
    const rawData = { data: { model: { toMobile: "123", orderEntries: "broken" } } };
    await expect(ingest(repo, { ...request(), rawData })).rejects.toThrow();

    const raw = await repo.getRawPayload("order", "unparsed-2026-12-14T08:00:00Z");
    expect(keys(raw)).not.toContain("toMobile");
  });
});
