import { productSchema, type Product } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { loadOrderBody, loadSnapshotBody } from "../../../test/helpers/fixtures";
import { parseOrder } from "./order-parser";
import { buildProducts } from "./product-merge";
import { parseSnapshot } from "./snapshot-parser";

const { order } = parseOrder(loadOrderBody());
const orderProductIds = [...new Set(order.lines.map((line) => line.productId))];

// The masked order and snapshot fixtures do not share product ids, so the test
// points the snapshot at a product that is really in the order.
function snapshotFor(productId: string, name = "Snapshot name"): Product {
  return { ...parseSnapshot(loadSnapshotBody()).product, productId, name };
}

describe("buildProducts", () => {
  it("gives one product per distinct product in the order, in order of first appearance", () => {
    const products = buildProducts(order, []);
    expect(products).toHaveLength(9);
    expect(products.map((product) => product.productId)).toEqual(orderProductIds);
  });

  it("uses the snapshot data for a product that has a snapshot", () => {
    const target = orderProductIds[2]!;
    const products = buildProducts(order, [snapshotFor(target)]);
    const merged = products.find((product) => product.productId === target);
    expect(merged).toEqual(snapshotFor(target));
    expect(merged?.snapshotStatus).toBe("found");
  });

  it("marks a product without a snapshot as missing, with an empty name, unit and lists", () => {
    const products = buildProducts(order, [snapshotFor(orderProductIds[0]!)]);
    const missing = products.filter((product) => product.snapshotStatus === "missing");
    expect(missing).toHaveLength(8);
    expect(missing[0]).toEqual({
      productId: orderProductIds[1],
      name: "",
      unit: "",
      minQuantity: 1,
      attributes: [],
      priceTiers: [],
      images: [],
      categoryIds: [],
      snapshotStatus: "missing",
    });
  });

  it("ignores a snapshot of a product that is not in the order", () => {
    const products = buildProducts(order, [snapshotFor("not-in-this-order")]);
    expect(products.every((product) => product.snapshotStatus === "missing")).toBe(true);
    expect(products).toHaveLength(9);
  });

  it("keeps the later snapshot when two snapshots have the same productId", () => {
    const target = orderProductIds[0]!;
    const products = buildProducts(order, [snapshotFor(target, "Older"), snapshotFor(target, "Newer")]);
    expect(products.find((product) => product.productId === target)?.name).toBe("Newer");
  });

  it("returns only products that pass productSchema", () => {
    const products = buildProducts(order, [snapshotFor(orderProductIds[0]!)]);
    for (const product of products) expect(productSchema.safeParse(product).success).toBe(true);
  });
});
