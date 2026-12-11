import { productSchema } from "@cucbong/core";
import { describe, expect, it } from "vitest";
import { loadExpectedSnapshot, loadSnapshotBody } from "../../../test/helpers/fixtures";
import { ParseError } from "./parse-error";
import { parseSnapshot } from "./snapshot-parser";

describe("parseSnapshot on the snapshot-1 fixture", () => {
  const expected = loadExpectedSnapshot();
  const { product, unreadableFields } = parseSnapshot(loadSnapshotBody());

  it("reads productId and name", () => {
    expect(product.productId).toBe(expected.product.productId);
    expect(product.name).toBe(expected.product.name);
  });

  it("reads unit and minQuantity", () => {
    expect(product.unit).toBe(expected.product.unit);
    expect(product.minQuantity).toBe(expected.product.minQuantity);
  });

  it("reads all 14 attributes in order", () => {
    expect(product.attributes).toHaveLength(14);
    expect(product.attributes).toEqual(expected.product.attributes);
  });

  it("turns price tiers from yuan into fen and keeps end 0 for the open tier", () => {
    expect(product.priceTiers).toEqual([
      { start: 1, end: 639, priceFen: 200 },
      { start: 640, end: 0, priceFen: 150 },
    ]);
    expect(product.priceTiers).toEqual(expected.product.priceTiers);
  });

  it("reads images, and category ids as text", () => {
    expect(product.images).toEqual(expected.product.images);
    expect(product.categoryIds).toEqual(["201547801", "10287", "125752001"]);
  });

  it("passes productSchema, is found, reports nothing, and has no description", () => {
    expect(productSchema.safeParse(product).success).toBe(true);
    expect(product.snapshotStatus).toBe("found");
    expect(unreadableFields).toEqual([]);
    expect(product).not.toHaveProperty("detail");
    expect(product).not.toHaveProperty("description");
  });
});

describe("parseSnapshot field details", () => {
  it("turns 0.29 yuan into 29 fen and 1.5 into 150 (no floating point error)", () => {
    const body = loadSnapshotBody();
    body.data.tradeInfo.priceRange = [
      { begin: 1, end: 9, price: 0.29 },
      { begin: 10, end: 0, price: 1.5 },
    ];
    expect(parseSnapshot(body).product.priceTiers.map((tier) => tier.priceFen)).toEqual([29, 150]);
  });

  it("adds https: to an image URL that starts with //", () => {
    const body = loadSnapshotBody();
    body.data.snapshotImages = [{ imageUrl: "//cbu01.alicdn.com/img/a.jpg" }];
    expect(parseSnapshot(body).product.images).toEqual(["https://cbu01.alicdn.com/img/a.jpg"]);
  });

  it("skips an attribute without name or value and reports its position", () => {
    const body = loadSnapshotBody();
    body.data.productInfo.featureAttribute = [{ name: "Material", value: "Cotton" }, { name: "Color" }, { value: "Red" }];
    const result = parseSnapshot(body);
    expect(result.product.attributes).toEqual([{ name: "Material", value: "Cotton" }]);
    expect(result.unreadableFields).toEqual(
      expect.arrayContaining(["productInfo.featureAttribute[1]", "productInfo.featureAttribute[2]"]),
    );
  });

  it("keeps several images in order and skips one without imageUrl", () => {
    const body = loadSnapshotBody();
    body.data.snapshotImages = [{ imageUrl: "https://a.test/1.jpg" }, {}, { imageUrl: "https://a.test/3.jpg" }];
    expect(parseSnapshot(body).product.images).toEqual(["https://a.test/1.jpg", "https://a.test/3.jpg"]);
  });
});

describe("parseSnapshot with missing data", () => {
  it.each([
    ["tradeInfo.priceRange", (b: ReturnType<typeof loadSnapshotBody>) => delete b.data.tradeInfo.priceRange, "priceTiers"],
    ["productInfo.featureAttribute", (b: ReturnType<typeof loadSnapshotBody>) => delete b.data.productInfo.featureAttribute, "attributes"],
    ["productInfo.categoryList", (b: ReturnType<typeof loadSnapshotBody>) => delete b.data.productInfo.categoryList, "categoryIds"],
    ["snapshotImages", (b: ReturnType<typeof loadSnapshotBody>) => delete b.data.snapshotImages, "images"],
  ] as const)("gives an empty list and reports %s when it is missing", (path, remove, field) => {
    const body = loadSnapshotBody();
    remove(body);
    const result = parseSnapshot(body);
    expect(result.product[field]).toEqual([]);
    expect(result.unreadableFields).toContain(path);
  });

  it("gives an empty name and reports productInfo.productName when it is missing", () => {
    const body = loadSnapshotBody();
    delete body.data.productInfo.productName;
    const result = parseSnapshot(body);
    expect(result.product.name).toBe("");
    expect(result.unreadableFields).toContain("productInfo.productName");
  });

  it("gives unit '' and minQuantity 1, and reports both, when they are missing", () => {
    const body = loadSnapshotBody();
    delete body.data.tradeInfo.unit;
    delete body.data.tradeInfo.minQuantity;
    const result = parseSnapshot(body);
    expect(result.product.unit).toBe("");
    expect(result.product.minQuantity).toBe(1);
    expect(result.unreadableFields).toEqual(expect.arrayContaining(["tradeInfo.unit", "tradeInfo.minQuantity"]));
  });
});

describe("parseSnapshot with wrong input", () => {
  it("throws ParseError when snapshotModel.sourceId is missing", () => {
    const body = loadSnapshotBody();
    delete body.data.snapshotModel.sourceId;
    expect(() => parseSnapshot(body)).toThrow(ParseError);
  });

  it("throws ParseError when data is missing or the input is text, a list or null", () => {
    for (const input of [{}, "text", [1, 2], null]) {
      expect(() => parseSnapshot(input)).toThrow(ParseError);
    }
  });

  it("does not change its input, and gives the same result twice", () => {
    const body = loadSnapshotBody();
    const before = structuredClone(body);
    const first = parseSnapshot(body);
    expect(body).toEqual(before);
    expect(parseSnapshot(body)).toEqual(first);
  });
});
