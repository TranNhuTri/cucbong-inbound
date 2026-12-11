import { orderSchema, type Order, type OrderLine } from "@cucbong/core";
import { ParseError } from "./parse-error";

export interface ParseOrderResult {
  order: Order;
  // 1688 key paths we expected but could not read, for example "carriage" or "orderEntries[0].sourceId".
  unreadableFields: string[];
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(source: RawRecord, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

// 1688 sends numbers as strings ("200", "2.0").
function readWholeNumber(source: RawRecord, key: string): number | undefined {
  const text = readText(source, key);
  if (text === undefined) return undefined;
  const value = Number(text);
  return Number.isInteger(value) ? value : undefined;
}

const CHINA_TIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const CHINA_UTC_OFFSET_HOURS = 8;

// "2025-01-01 04:00:00" (China time) -> "2024-12-31T20:00:00Z"
function chinaTimeToIso(text: string | undefined): string | undefined {
  const match = text === undefined ? null : CHINA_TIME.exec(text);
  if (!match) return undefined;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number) as [number, number, number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day, hour - CHINA_UTC_OFFSET_HOURS, minute, second));
  return date.toISOString().replace(".000Z", "Z");
}

function readVariant(entry: RawRecord): string {
  const specInfo = entry.specInfoModel;
  const items = isRecord(specInfo) && Array.isArray(specInfo.specItems) ? specInfo.specItems : [];
  return items
    .filter(isRecord)
    .map((item) => `${readText(item, "specName") ?? ""}: ${readText(item, "specValue") ?? ""}`)
    .join(", ");
}

function readLine(entry: RawRecord, index: number, unreadableFields: string[]): OrderLine | undefined {
  const lineId = readText(entry, "id");
  const productId = readText(entry, "sourceId");
  const unitPriceFen = readWholeNumber(entry, "price");
  const quantity = readWholeNumber(entry, "quantity");
  const lineTotalFen = readWholeNumber(entry, "amount");
  const imageUrl = readText(entry, "imageUrl");

  const required = { id: lineId, sourceId: productId, price: unitPriceFen, quantity, amount: lineTotalFen, imageUrl };
  const missing = Object.entries(required).filter(([, value]) => value === undefined);
  if (missing.length > 0) {
    for (const [key] of missing) unreadableFields.push(`orderEntries[${index}].${key}`);
    return undefined;
  }

  return {
    lineId: lineId!,
    productId: productId!,
    name: readText(entry, "productName") ?? "",
    variant: readVariant(entry),
    unitPriceFen: unitPriceFen!,
    lineTotalFen: lineTotalFen!,
    quantity: quantity!,
    // 1688 image links start with "//".
    imageUrl: imageUrl!.startsWith("//") ? `https:${imageUrl}` : imageUrl!,
  };
}

// rawData is the order API response body. Only the part we use is read; the rest is ignored.
export function parseOrder(rawData: unknown): ParseOrderResult {
  const model = isRecord(rawData) && isRecord(rawData.data) ? rawData.data.model : undefined;
  if (!isRecord(model)) throw new ParseError("data.model is missing in the order response");

  const unreadableFields: string[] = [];
  const readMoney = (key: string): number | undefined => {
    const value = readWholeNumber(model, key);
    if (value === undefined) unreadableFields.push(key);
    return value;
  };

  const orderId = readText(model, "id");
  const createdAt = chinaTimeToIso(readText(model, "gmtCreate"));
  const paidAt = chinaTimeToIso(readText(model, "gmtPayment"));
  if (orderId === undefined || createdAt === undefined || paidAt === undefined) {
    throw new ParseError("the order has no readable id, gmtCreate or gmtPayment");
  }

  const entries = Array.isArray(model.orderEntries) ? model.orderEntries : [];
  const lines = entries.flatMap((entry, index) => {
    const line = isRecord(entry) ? readLine(entry, index, unreadableFields) : undefined;
    return line ? [line] : [];
  });
  if (lines.length === 0) throw new ParseError("no order line could be read");

  const shippingFeeFen = readMoney("carriage") ?? 0;
  const discountFen = readMoney("allPromotionFee") ?? 0;
  const linesFen = lines.reduce((sum, line) => sum + line.lineTotalFen, 0);
  const totalPaidFen = readMoney("sumPayment") ?? linesFen + shippingFeeFen - discountFen;

  const logistics = model.logistics;
  const result = orderSchema.safeParse({
    orderId,
    sellerName: readText(model, "sellerCompanyName"),
    createdAt,
    paidAt,
    trackingNumber: isRecord(logistics) ? readText(logistics, "billNo") : undefined,
    shippingFeeFen,
    discountFen,
    totalPaidFen,
    lines,
  });
  if (!result.success) throw new ParseError(`the parsed order is invalid: ${result.error.message}`);

  return { order: result.data, unreadableFields };
}
