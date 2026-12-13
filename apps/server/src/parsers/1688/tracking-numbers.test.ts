import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../../test/helpers/fixtures";
import { parseTrackingNumbers } from "./tracking-numbers";

describe("parseTrackingNumbers", () => {
  it("reads the code from the order-1 fixture once, although every line repeats it", () => {
    expect(parseTrackingNumbers(loadOrderBody())).toEqual(["20250101010000"]);
  });

  it("collects the distinct codes of an order split into several parcels, in line order", () => {
    const body = loadOrderBody();
    const codes = ["YT1", "YT2", "YT1", "YT3"];
    for (const [index, code] of codes.entries()) {
      (body.data.model.orderEntries[index]!.extensionInfo as { entryExtension: { trackingNo: string } }).entryExtension.trackingNo = code;
    }
    expect(parseTrackingNumbers(body).slice(0, 3)).toEqual(["YT1", "YT2", "YT3"]);
  });

  it("falls back to logistics.billNo when no line has a code", () => {
    const body = loadOrderBody();
    for (const entry of body.data.model.orderEntries) {
      delete (entry.extensionInfo as { entryExtension: Record<string, unknown> }).entryExtension.trackingNo;
    }
    body.data.model.logistics.billNo = "BILL1";
    expect(parseTrackingNumbers(body)).toEqual(["BILL1"]);
  });

  it("returns an empty list when the response has no model", () => {
    expect(parseTrackingNumbers({})).toEqual([]);
  });
});
