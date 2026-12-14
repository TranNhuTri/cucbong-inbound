import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../../test/helpers/fixtures";
import { parseOrder } from "./order-parser";
import { redactOrderPayload } from "./redact-order-payload";

function keyPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => keyPaths(item, `${prefix}[]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [`${prefix}.${key}`, ...keyPaths(child, `${prefix}.${key}`)]);
  }
  return [];
}

// Same list as the structure check recorded in docs/plan/M4-MULTI-USER-DEPLOY.md.
const CONTACT_PATHS = [
  ".data.model.toFullName",
  ".data.model.toMobile",
  ".data.model.toRealMobile",
  ".data.model.toArea",
  ".data.model.withModules.logisticInfo.toFullName",
  ".data.model.withModules.logisticInfo.toMobile",
  ".data.model.withModules.logisticInfo.toRealMobile",
  ".data.model.withModules.logisticInfo.toArea",
  ".data.model.buyerLoginId",
  ".data.model.buyerMemberId",
  ".data.model.sellerMobile",
  ".data.model.sellerPhone",
  ".data.bizExtMap.member.mobile",
  ".data.bizExtMap.member.phone",
];

// A key that looks like contact data must never survive, even if 1688 adds a new one.
const LOOKS_LIKE_CONTACT = /mobile|phone|fullname|receiver|consignee|toarea/i;

describe("redactOrderPayload", () => {
  it("removes every known contact field from the order body", () => {
    const before = keyPaths(loadOrderBody());
    for (const path of CONTACT_PATHS) expect(before, `fixture should contain ${path}`).toContain(path);

    const after = keyPaths(redactOrderPayload(loadOrderBody()));

    for (const path of CONTACT_PATHS) expect(after).not.toContain(path);
  });

  it("leaves no key that looks like contact data", () => {
    const leftovers = keyPaths(redactOrderPayload(loadOrderBody())).filter((path) => LOOKS_LIKE_CONTACT.test(path));
    expect(leftovers).toEqual([]);
  });

  it("also works on a whole capture with entries[].body", () => {
    const capture = JSON.parse(readFileSync(new URL("../../../test/fixtures/1688/order-1.json", import.meta.url), "utf8"));
    const leftovers = keyPaths(redactOrderPayload(capture)).filter((path) => LOOKS_LIKE_CONTACT.test(path));
    expect(leftovers).toEqual([]);
  });

  it("does not change what the parser reads", () => {
    expect(parseOrder(redactOrderPayload(loadOrderBody()) as Record<string, unknown>)).toEqual(parseOrder(loadOrderBody()));
  });

  it("does not modify its input", () => {
    const body = loadOrderBody();
    const copy = structuredClone(body);
    redactOrderPayload(body);
    expect(body).toEqual(copy);
  });

  it("keeps the rest of the payload as it was", () => {
    const before = keyPaths(loadOrderBody());
    const after = keyPaths(redactOrderPayload(loadOrderBody()));
    expect(after.length).toBe(before.length - CONTACT_PATHS.length);
  });
});
