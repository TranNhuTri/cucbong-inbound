import { describe, expect, it } from "vitest";
import { ingestRequestSchema } from "./ingest";

const base = {
  rawData: { anything: "from 1688" },
  pageUrl: "https://trade.1688.com/order/buyer_order_detail.htm",
  receivedAt: "2026-12-11T10:00:00Z",
};

describe("ingestRequestSchema", () => {
  it("accepts type order with an object in rawData", () => {
    expect(ingestRequestSchema.safeParse({ ...base, type: "order" }).success).toBe(true);
  });

  it("accepts type snapshot with an object in rawData", () => {
    expect(ingestRequestSchema.safeParse({ ...base, type: "snapshot" }).success).toBe(true);
  });

  it("rejects an unknown or missing type", () => {
    expect(ingestRequestSchema.safeParse({ ...base, type: "parcel" }).success).toBe(false);
    expect(ingestRequestSchema.safeParse(base).success).toBe(false);
  });

  it("rejects rawData that is not an object", () => {
    for (const rawData of ["text", [1, 2], null, 42]) {
      expect(ingestRequestSchema.safeParse({ ...base, type: "order", rawData }).success).toBe(false);
    }
  });

  it("accepts any object inside rawData", () => {
    // Only parsers/1688 knows the 1688 shape; core must not.
    const result = ingestRequestSchema.safeParse({ ...base, type: "order", rawData: { abc: 1 } });
    expect(result.success).toBe(true);
  });

  it("rejects a request without pageUrl or receivedAt", () => {
    const { pageUrl: _pageUrl, ...withoutPageUrl } = base;
    const { receivedAt: _receivedAt, ...withoutReceivedAt } = base;
    expect(ingestRequestSchema.safeParse({ ...withoutPageUrl, type: "order" }).success).toBe(false);
    expect(ingestRequestSchema.safeParse({ ...withoutReceivedAt, type: "order" }).success).toBe(false);
  });

  it("rejects a pageUrl that is not a URL", () => {
    expect(ingestRequestSchema.safeParse({ ...base, type: "order", pageUrl: "not a url" }).success).toBe(false);
  });
});
