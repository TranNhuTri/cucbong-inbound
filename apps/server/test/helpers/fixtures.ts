import { readFileSync } from "node:fs";

const fixtureDir = new URL("../fixtures/1688/", import.meta.url);

// The part of the order API response the tests change. Everything else stays untyped on purpose.
export interface OrderBody {
  data: {
    model: {
      logistics: Record<string, unknown>;
      orderEntries: Record<string, unknown>[];
      [key: string]: unknown;
    };
  };
  [key: string]: unknown;
}

// A fresh copy each call, so a test can edit it without affecting the others.
export function loadOrderBody(): OrderBody {
  const capture = JSON.parse(readFileSync(new URL("order-1.json", fixtureDir), "utf8")) as {
    entries: { body: OrderBody }[];
  };
  const first = capture.entries[0];
  if (!first) throw new Error("order-1.json has no captured entry");
  return structuredClone(first.body);
}

export function loadExpectedOrder() {
  return JSON.parse(readFileSync(new URL("order-1.expected.json", fixtureDir), "utf8")) as {
    order: Record<string, unknown>;
    lineCount: number;
    productCount: number;
    lineTotalSumFen: number;
    sampleLines: Record<string, Record<string, unknown>>;
  };
}
