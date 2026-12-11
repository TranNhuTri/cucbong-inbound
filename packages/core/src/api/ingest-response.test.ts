import { describe, expect, it } from "vitest";
import { ingestResponseSchema } from "./ingest-response";

const warnings = { missingFields: [], totalMismatch: null };

describe("ingestResponseSchema", () => {
  it("accepts an order result with snapshot targets", () => {
    const result = ingestResponseSchema.safeParse({
      type: "order",
      orderId: "o1",
      lineCount: 32,
      warnings,
      snapshotTargets: [{ productId: "p1", entryId: "e1" }],
    });
    expect(result.success).toBe(true);
  });

  it("accepts a snapshot result", () => {
    expect(ingestResponseSchema.safeParse({ type: "snapshot", productId: "p1", missingFields: [] }).success).toBe(true);
  });

  it("rejects an unknown type and a target without entryId", () => {
    expect(ingestResponseSchema.safeParse({ type: "parcel" }).success).toBe(false);
    const bad = { type: "order", orderId: "o1", lineCount: 1, warnings, snapshotTargets: [{ productId: "p1" }] };
    expect(ingestResponseSchema.safeParse(bad).success).toBe(false);
  });
});
