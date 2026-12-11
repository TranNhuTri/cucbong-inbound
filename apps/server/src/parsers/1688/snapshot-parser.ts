import { productSchema, type Product } from "@cucbong/core";
import { ParseError } from "./parse-error";
import { isRecord, readNumber, readText, readWholeNumber, withHttps, type RawRecord } from "./raw-readers";

export interface ParseSnapshotResult {
  product: Product;
  // 1688 key paths we expected but could not read, for example "tradeInfo.priceRange".
  unreadableFields: string[];
}

type PriceTier = Product["priceTiers"][number];

function readPriceTier(item: unknown): PriceTier | undefined {
  if (!isRecord(item)) return undefined;
  const start = readWholeNumber(item, "begin");
  const end = readWholeNumber(item, "end");
  const priceYuan = readNumber(item, "price");
  if (start === undefined || end === undefined || priceYuan === undefined) return undefined;
  // Tier prices are in yuan here (unlike the order API, which uses fen).
  return { start, end, priceFen: Math.round(priceYuan * 100) };
}

function readAttribute(item: unknown): Product["attributes"][number] | undefined {
  if (!isRecord(item)) return undefined;
  const name = readText(item, "name");
  const value = readText(item, "value");
  return name === undefined || value === undefined ? undefined : { name, value };
}

function readImage(item: unknown): string | undefined {
  const url = isRecord(item) ? readText(item, "imageUrl") : undefined;
  return url === undefined ? undefined : withHttps(url);
}

// Reads a list field; items that cannot be read are skipped and reported with their position.
function readList<T>(
  source: RawRecord,
  key: string,
  path: string,
  readItem: (item: unknown) => T | undefined,
  unreadableFields: string[],
): T[] {
  const items = source[key];
  if (!Array.isArray(items)) {
    unreadableFields.push(path);
    return [];
  }
  return items.flatMap((item, index) => {
    const value = readItem(item);
    if (value === undefined) unreadableFields.push(`${path}[${index}]`);
    return value === undefined ? [] : [value];
  });
}

// rawData is the snapshot API response body. The description (productInfo.detail) is ignored on purpose.
export function parseSnapshot(rawData: unknown): ParseSnapshotResult {
  const data = isRecord(rawData) ? rawData.data : undefined;
  if (!isRecord(data)) throw new ParseError("data is missing in the snapshot response");

  const snapshotModel = isRecord(data.snapshotModel) ? data.snapshotModel : {};
  const productId = readText(snapshotModel, "sourceId");
  if (productId === undefined) throw new ParseError("snapshotModel.sourceId is missing in the snapshot response");

  const productInfo = isRecord(data.productInfo) ? data.productInfo : {};
  const tradeInfo = isRecord(data.tradeInfo) ? data.tradeInfo : {};
  const unreadableFields: string[] = [];

  const name = readText(productInfo, "productName");
  if (name === undefined) unreadableFields.push("productInfo.productName");
  const unit = readText(tradeInfo, "unit");
  if (unit === undefined) unreadableFields.push("tradeInfo.unit");
  const minQuantity = readWholeNumber(tradeInfo, "minQuantity");
  if (minQuantity === undefined || minQuantity < 1) unreadableFields.push("tradeInfo.minQuantity");

  const result = productSchema.safeParse({
    productId,
    name: name ?? "",
    unit: unit ?? "",
    minQuantity: minQuantity !== undefined && minQuantity >= 1 ? minQuantity : 1,
    attributes: readList(productInfo, "featureAttribute", "productInfo.featureAttribute", readAttribute, unreadableFields),
    priceTiers: readList(tradeInfo, "priceRange", "tradeInfo.priceRange", readPriceTier, unreadableFields),
    images: readList(data, "snapshotImages", "snapshotImages", readImage, unreadableFields),
    categoryIds: readList(
      productInfo,
      "categoryList",
      "productInfo.categoryList",
      (id) => (typeof id === "number" || typeof id === "string" ? String(id) : undefined),
      unreadableFields,
    ),
    snapshotStatus: "found",
  });
  if (!result.success) throw new ParseError(`the parsed snapshot is invalid: ${result.error.message}`);

  return { product: result.data, unreadableFields };
}
