import { describe, expect, it } from "vitest";
import { imageActions, imagePlanPath } from "./image-target";

const base = "https://air.1688.com/app/ctf-page/";
const order = base + "trade-order-detail/index.html";
const snapshot = base + "trade-migration/offer-snapshot.html";

describe("image actions for the active page", () => {
  it("offers only the whole order and preserves long IDs", () => {
    const actions = imageActions(order + "?spm=x&orderId=1234567890123456789");
    expect(actions.map(imagePlanPath)).toEqual(["/api/orders/1234567890123456789/image-plan"]);
  });

  it.each([snapshot, "https://trade.1688.com/order/offer_snapshot.htm"])("offers both scopes on %s", (url) => {
    expect(imageActions(url + "?order_entry_id=123").map(imagePlanPath)).toEqual([
      "/api/image-plan?entryId=123&scope=product",
      "/api/image-plan?entryId=123&scope=order",
    ]);
  });

  it.each(["", order, order + "?orderId=../", snapshot + "?orderId=1", "https://example.org/?orderId=1", order.replace("air.", "other.") + "?orderId=1"])("ignores unsupported pages or invalid IDs (%s)", (url) => {
    expect(imageActions(url)).toEqual([]);
  });
});
