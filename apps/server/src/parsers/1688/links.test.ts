import { describe, expect, it } from "vitest";
import { buildLineSnapshotPageUrl, buildOrderUrl, buildProductUrl, buildSnapshotUrl } from "./links";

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

describe("buildLineSnapshotPageUrl", () => {
  it("builds the snapshot page link from the order entry id", () => {
    expect(buildLineSnapshotPageUrl("5127906600341025147")).toBe(
      "https://air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html?order_entry_id=5127906600341025147&spm=a360q.8728381.link-oneline-link-btn",
    );
  });

  it("rejects an empty id", () => {
    expect(() => buildLineSnapshotPageUrl("")).toThrow();
  });
});

describe("buildOrderUrl", () => {
  it("builds the order detail page link", () => {
    expect(buildOrderUrl("5127906600341007501")).toBe(
      "https://air.1688.com/app/ctf-page/trade-order-detail/index.html?orderId=5127906600341007501&spm=a360q.8274423%2Fnew.topbar.orderdetails",
    );
  });

  it("rejects an empty id", () => {
    expect(() => buildOrderUrl("")).toThrow();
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
