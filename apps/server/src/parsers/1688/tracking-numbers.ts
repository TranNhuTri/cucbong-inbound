import { isRecord, readText } from "./raw-readers";

// An order split into several parcels has one code per parcel, repeated on each of its lines
// (orderEntries[].extensionInfo.entryExtension.trackingNo). logistics.billNo is only a fallback.
// rawData is the order API response body, the same input as parseOrder.
export function parseTrackingNumbers(rawData: unknown): string[] {
  const model = isRecord(rawData) && isRecord(rawData.data) ? rawData.data.model : undefined;
  if (!isRecord(model)) return [];

  const entries = Array.isArray(model.orderEntries) ? model.orderEntries : [];
  const fromLines = entries.flatMap((entry) => {
    const extension = isRecord(entry) ? entry.extensionInfo : undefined;
    const entryExtension = isRecord(extension) ? extension.entryExtension : undefined;
    const code = isRecord(entryExtension) ? readText(entryExtension, "trackingNo") : undefined;
    return code === undefined ? [] : [code];
  });
  const codes = [...new Set(fromLines)];
  if (codes.length > 0) return codes;

  const billNo = isRecord(model.logistics) ? readText(model.logistics, "billNo") : undefined;
  return billNo === undefined ? [] : [billNo];
}
