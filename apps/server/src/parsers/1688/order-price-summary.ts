import type { OrderPriceItem } from "@cucbong/core";
import { isRecord, readWholeNumber, type RawRecord } from "./raw-readers";

// The price entries shown at the bottom of a 1688 order, in display order.
// Entries the response does not have are skipped.
const PRICE_ENTRIES: { key: OrderPriceItem["key"]; from: "model" | "promotion"; field: string }[] = [
  { key: "goodsTotal", from: "promotion", field: "sumMaxGoodsAmount" },
  { key: "shipping", from: "model", field: "carriage" },
  { key: "productPromotion", from: "promotion", field: "productPromotion" },
  { key: "shopPromotion", from: "promotion", field: "shopPromotion" },
  { key: "plusPromotion", from: "promotion", field: "sumPlusPromotion" },
  { key: "wholesalePromotion", from: "promotion", field: "sumWholeSalePromotion" },
  { key: "bybtPromotion", from: "promotion", field: "sumBybtPromotion" },
  { key: "totalPaid", from: "model", field: "sumPayment" },
];

// rawData is the order API response body, the same input as parseOrder.
export function parseOrderPriceSummary(rawData: unknown): OrderPriceItem[] {
  const model = isRecord(rawData) && isRecord(rawData.data) ? rawData.data.model : undefined;
  if (!isRecord(model)) return [];
  const extension = model.extensionInfo;
  const promotion: RawRecord = isRecord(extension) && isRecord(extension.new_promotion) ? extension.new_promotion : {};
  const sources = { model, promotion };

  return PRICE_ENTRIES.flatMap(({ key, from, field }) => {
    const amountFen = readWholeNumber(sources[from], field);
    return amountFen === undefined ? [] : [{ key, amountFen }];
  });
}
