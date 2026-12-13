import type { Order, Product } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { downloadFolders, imageExtension, planImageFolders } from "./product-images";

function line(lineId: string, productId: string, imageUrl: string): Order["lines"][number] {
  return { lineId, productId, name: "n", variant: "v", unitPriceFen: 100, quantity: 1, lineTotalFen: 100, imageUrl };
}
function product(productId: string, images: string[]): Product {
  return { productId, name: "", unit: "", minQuantity: 1, attributes: [], priceTiers: [], images, categoryIds: [], snapshotStatus: "found" };
}
const order = {
  orderId: "o1",
  createdAt: "2026-12-10T08:00:00Z",
  paidAt: "2026-12-11T10:00:00Z",
  shippingFeeFen: 0,
  discountFen: 0,
  totalPaidFen: 300,
  lines: [line("l1", "pA", "https://x.test/line-a.jpg"), line("l2", "pA", "https://x.test/line-a2.jpg"), line("l3", "pB", "https://x.test/line-b.jpg")],
} as Order;

describe("planImageFolders", () => {
  it("makes one folder per product, numbered by first appearance, even when a product has several lines", () => {
    const plan = planImageFolders(order, [product("pB", ["https://x.test/b1.jpg"]), product("pA", ["https://x.test/a1.jpg", "https://x.test/a2.jpg", "https://x.test/a1.jpg"])], new Map());
    expect(plan).toEqual([
      { folder: "1", productId: "pA", imageUrls: ["https://x.test/a1.jpg", "https://x.test/a2.jpg"] },
      { folder: "2", productId: "pB", imageUrls: ["https://x.test/b1.jpg"] },
    ]);
  });

  it("puts the snapshot photos first (0, 1...), then the description images in page order", () => {
    const plan = planImageFolders(order, [product("pA", ["https://x.test/variant.jpg"])], new Map([["pA", ["https://x.test/d1.jpg", "https://x.test/d2.gif"]]]));
    expect(plan[0]!.imageUrls).toEqual(["https://x.test/variant.jpg", "https://x.test/d1.jpg", "https://x.test/d2.gif"]);
  });

  it("falls back to the first line's picture when the product has no snapshot photos", () => {
    const plan = planImageFolders(order, [], new Map());
    expect(plan.map((folder) => folder.imageUrls)).toEqual([["https://x.test/line-a.jpg"], ["https://x.test/line-b.jpg"]]);
  });
});

describe("imageExtension", () => {
  it("reads the extension from the URL path, defaulting to jpg", () => {
    expect(imageExtension("https://x.test/a.PNG")).toBe("png");
    expect(imageExtension("https://x.test/a.jpeg?x=1")).toBe("jpg");
    expect(imageExtension("https://x.test/a")).toBe("jpg");
    expect(imageExtension("not a url")).toBe("jpg");
  });
});

describe("downloadFolders", () => {
  it("names files 0, 1, 2 inside each folder in page order and skips images that fail to download", async () => {
    const folders = [
      { folder: "1", productId: "pA", imageUrls: ["https://x.test/a1.jpg", "https://x.test/a2.png", "https://x.test/bad.jpg"] },
      { folder: "2", productId: "pB", imageUrls: ["https://x.test/b1.gif"] },
    ];
    const files = await downloadFolders(folders, async (url) => (url.includes("bad") ? null : Buffer.from(url)));
    expect(files.map((file) => file.path)).toEqual(["1/0.jpg", "1/1.png", "2/0.gif"]);
  });
});
