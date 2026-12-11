import { describe, expect, it } from "vitest";
import { buildProductUrl, buildSnapshotUrl } from "./links";

describe("buildSnapshotUrl", () => {
  it("builds the trade snapshot link from the entry id", () => {
    expect(buildSnapshotUrl("1000000000000000011")).toBe(
      "https://trade.1688.com/order/offer_snapshot.htm?order_entry_id=1000000000000000011",
    );
  });

  it("throws on an empty entry id", () => {
    expect(() => buildSnapshotUrl("")).toThrow();
  });
});

describe("buildProductUrl", () => {
  it("builds the product page link from the product id (format not verified yet)", () => {
    expect(buildProductUrl("1000000000009")).toBe("https://detail.1688.com/offer/1000000000009.html");
  });

  it("throws on an empty product id", () => {
    expect(() => buildProductUrl("")).toThrow();
  });
});
