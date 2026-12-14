import type { Product } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { parseOrder } from "../parsers/1688/order-parser";
import { createAccountRepository, type AccountRepository } from "./account-repository";
import { openDatabase } from "./database";
import { createRepository, type Repository } from "./repository";

const { order } = parseOrder(loadOrderBody());

function product(productId: string, snapshotStatus: "found" | "missing", name = ""): Product {
  return {
    productId,
    name,
    unit: snapshotStatus === "found" ? "piece" : "",
    minQuantity: 1,
    attributes: snapshotStatus === "found" ? [{ name: "Material", value: "Cotton" }] : [],
    priceTiers: [],
    images: [],
    categoryIds: [],
    snapshotStatus,
  };
}

let repository: Repository;
let accounts: AccountRepository;
beforeEach(async () => {
  const db = await openDatabase(":memory:");
  repository = createRepository(db);
  accounts = createAccountRepository(db);
});

describe("orders", () => {
  it("saves an order and reads it back with its lines in order", async () => {
    await repository.saveOrder(order, ["carriage"]);
    const stored = await repository.getOrder(order.orderId);
    expect(stored?.order).toEqual(order);
    expect(stored?.unreadableFields).toEqual(["carriage"]);
  });

  it("finds the order and product that own a line id", async () => {
    await repository.saveOrder(order, []);
    const line = order.lines[1]!;
    expect(await repository.findLineOwner(line.lineId)).toEqual({ orderId: order.orderId, productId: line.productId });
    expect(await repository.findLineOwner("nope")).toBeUndefined();
  });

  it("returns undefined for an unknown order", async () => {
    expect(await repository.getOrder("nope")).toBeUndefined();
  });

  it("keeps one row when the same order is saved twice", async () => {
    await repository.saveOrder(order, []);
    await repository.saveOrder(order, []);
    const list = await repository.listOrders();
    expect(list).toEqual([
      { orderId: order.orderId, paidAt: order.paidAt, lineCount: 32, totalPaidFen: 25370, meta: { version: 2, importedBy: null, updatedBy: null, updatedAt: expect.any(String) } },
    ]);
  });

  it("counts the lines of each order separately", async () => {
    const small = { ...order, orderId: "small-order", lines: order.lines.slice(0, 3).map((line) => ({ ...line, lineId: `small-${line.lineId}` })) };
    await repository.saveOrder(order, []);
    await repository.saveOrder(small, []);
    const counts = Object.fromEntries((await repository.listOrders()).map((summary) => [summary.orderId, summary.lineCount]));
    expect(counts).toEqual({ [order.orderId]: 32, "small-order": 3 });
  });

  it("deletes one order with its lines and raw capture, and leaves the other orders", async () => {
    const other = { ...order, orderId: "other-order", lines: order.lines.slice(0, 2).map((line) => ({ ...line, lineId: `other-${line.lineId}` })) };
    await repository.saveOrder(order, []);
    await repository.saveOrder(other, []);
    await repository.saveRawPayload({ type: "order", externalId: order.orderId, rawData: { a: 1 }, pageUrl: "https://x.test", receivedAt: "2026-12-11T10:00:00Z" });

    expect(await repository.deleteOrder(order.orderId)).toBe(true);

    expect(await repository.getOrder(order.orderId)).toBeUndefined();
    expect(await repository.getRawPayload("order", order.orderId)).toBeUndefined();
    expect((await repository.listOrders()).map((summary) => summary.orderId)).toEqual(["other-order"]);
    expect((await repository.getOrder("other-order"))?.order.lines).toHaveLength(2);
    expect(await repository.deleteOrder(order.orderId)).toBe(false);
  });

  it("re-import keeps the fields the user owns and the translations", async () => {
    await repository.saveOrder(order, []);
    await repository.updateOrderInputs(order.orderId, { exchangeRate: 3600, warehouseFeeVnd: 50000, weightGrams: 1200, notes: "check box 3" });
    const firstLine = order.lines[0]!;
    await repository.saveTranslations([{ lineId: firstLine.lineId, nameVi: "Tên", variantVi: "Biến thể" }]);

    await repository.saveOrder({ ...order, shippingFeeFen: 3000 }, []);

    const stored = await repository.getOrder(order.orderId);
    expect(stored?.order.shippingFeeFen).toBe(3000);
    expect(stored?.inputs).toEqual({ exchangeRate: 3600, warehouseFeeVnd: 50000, weightGrams: 1200, notes: "check box 3" });
    expect(stored?.translations[firstLine.lineId]).toEqual({ nameVi: "Tên", variantVi: "Biến thể" });
  });

  it("re-import removes lines that are no longer in the order", async () => {
    await repository.saveOrder(order, []);
    await repository.saveOrder({ ...order, lines: order.lines.slice(0, 5) }, []);
    expect((await repository.getOrder(order.orderId))?.order.lines).toHaveLength(5);
  });

  it("lists the most recently paid order first", async () => {
    await repository.saveOrder(order, []);
    await repository.saveOrder({ ...order, orderId: "newer", paidAt: "2030-01-01T00:00:00Z", lines: order.lines.map((l) => ({ ...l, lineId: `n-${l.lineId}` })) }, []);
    expect((await repository.listOrders()).map((o) => o.orderId)).toEqual(["newer", order.orderId]);
  });

  it("updateOrderInputs reports not_found for an unknown order and ok for a known one", async () => {
    expect(await repository.updateOrderInputs("nope", { notes: "x" })).toEqual({ status: "not_found" });
    await repository.saveOrder(order, []);
    expect(await repository.updateOrderInputs(order.orderId, { notes: "x" })).toEqual({ status: "ok", version: 2 });
  });
});

describe("products", () => {
  it("a product is shared by two orders", async () => {
    const shared = order.lines[0]!.productId;
    await repository.saveProducts([product(shared, "found", "Shared")]);
    const second = { ...order, orderId: "second", lines: order.lines.slice(0, 1).map((l) => ({ ...l, lineId: "second-line" })) };
    await repository.saveOrder(order, []);
    await repository.saveOrder(second, []);
    expect((await repository.getOrder("second"))?.products[0]?.name).toBe("Shared");
    expect((await repository.getOrder(order.orderId))?.products.find((p) => p.productId === shared)?.name).toBe("Shared");
  });

  it("a missing product does not replace one that has a snapshot", async () => {
    await repository.saveProducts([product("p1", "found", "Real")]);
    await repository.saveProducts([product("p1", "missing")]);
    expect(await repository.getProduct("p1")).toEqual(product("p1", "found", "Real"));
  });

  it("a snapshot replaces a missing product", async () => {
    await repository.saveProducts([product("p1", "missing")]);
    await repository.saveProducts([product("p1", "found", "Real")]);
    expect((await repository.getProduct("p1"))?.snapshotStatus).toBe("found");
  });
});

describe("raw payloads and settings", () => {
  it("keeps the latest raw payload per type and id", async () => {
    const base = { type: "order" as const, externalId: "o1", pageUrl: "https://a.test", receivedAt: "2026-12-11T00:00:00Z" };
    await repository.saveRawPayload({ ...base, rawData: { v: 1 } });
    await repository.saveRawPayload({ ...base, rawData: { v: 2 } });
    expect(await repository.getRawPayload("order", "o1")).toEqual({ v: 2 });
    expect(await repository.getRawPayload("snapshot", "o1")).toBeUndefined();
  });

  it("stores and overwrites a setting", async () => {
    expect(await repository.getSetting("k")).toBeUndefined();
    await repository.setSetting("k", "1");
    await repository.setSetting("k", "2");
    expect(await repository.getSetting("k")).toBe("2");
  });
});

describe("shared workspace: who, when and version", () => {
  const t0 = new Date("2026-12-14T08:00:00Z");
  const t1 = new Date("2026-12-14T09:00:00Z");

  async function person(email: string, displayName: string): Promise<string> {
    return (await accounts.createUser({ email, displayName, role: "staff" }))!.id;
  }

  it("starts at version 1 with the importer recorded", async () => {
    const linh = await person("linh@example.com", "Linh");
    await repository.saveOrder(order, [], { actorId: linh, now: t0 });
    expect((await repository.getOrder(order.orderId))?.meta).toEqual({
      version: 1,
      importedBy: { userId: linh, displayName: "Linh" },
      updatedBy: { userId: linh, displayName: "Linh" },
      updatedAt: "2026-12-14T08:00:00Z",
    });
  });

  it("two people importing the same order update one record, the first importer stays", async () => {
    const linh = await person("linh@example.com", "Linh");
    const mai = await person("mai@example.com", "Mai");
    await repository.saveOrder(order, [], { actorId: linh, now: t0 });
    await repository.saveOrder(order, [], { actorId: mai, now: t1 });

    expect(await repository.listOrders()).toHaveLength(1);
    const meta = (await repository.getOrder(order.orderId))?.meta;
    expect(meta).toMatchObject({ version: 2, importedBy: { displayName: "Linh" }, updatedBy: { displayName: "Mai" }, updatedAt: "2026-12-14T09:00:00Z" });
  });

  it("the order list carries the same who and when", async () => {
    const linh = await person("linh@example.com", "Linh");
    await repository.saveOrder(order, [], { actorId: linh, now: t0 });
    await repository.updateOrderInputs(order.orderId, { notes: "x" }, { now: t1 });

    expect((await repository.listOrders())[0]?.meta).toEqual({
      version: 2,
      importedBy: { userId: linh, displayName: "Linh" },
      updatedBy: null,
      updatedAt: "2026-12-14T09:00:00Z",
    });
  });

  it("an import without a signed-in user leaves who as null", async () => {
    await repository.saveOrder(order, []);
    expect((await repository.getOrder(order.orderId))?.meta).toMatchObject({ importedBy: null, updatedBy: null });
  });

  it("an edit records who saved it and bumps the version", async () => {
    const linh = await person("linh@example.com", "Linh");
    await repository.saveOrder(order, [], { now: t0 });
    expect(await repository.updateOrderInputs(order.orderId, { notes: "box 3" }, { actorId: linh, now: t1 })).toEqual({ status: "ok", version: 2 });
    expect((await repository.getOrder(order.orderId))?.meta).toMatchObject({ version: 2, updatedBy: { displayName: "Linh" }, updatedAt: "2026-12-14T09:00:00Z" });
  });

  it("rejects an edit made on a stale version and changes nothing", async () => {
    await repository.saveOrder(order, []);
    await repository.updateOrderInputs(order.orderId, { notes: "first" }, { expectedVersion: 1 });

    const result = await repository.updateOrderInputs(order.orderId, { notes: "second" }, { expectedVersion: 1 });

    expect(result).toEqual({ status: "version_conflict", currentVersion: 2 });
    expect((await repository.getOrder(order.orderId))?.inputs.notes).toBe("first");
  });

  it("an edit without expectedVersion always applies", async () => {
    await repository.saveOrder(order, []);
    await repository.updateOrderInputs(order.orderId, { notes: "a" });
    expect(await repository.updateOrderInputs(order.orderId, { notes: "b" })).toEqual({ status: "ok", version: 3 });
  });

  it("two saves on the same version cannot both win", async () => {
    await repository.saveOrder(order, []);
    const results = await Promise.all([
      repository.updateOrderInputs(order.orderId, { notes: "a" }, { expectedVersion: 1 }),
      repository.updateOrderInputs(order.orderId, { notes: "b" }, { expectedVersion: 1 }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["ok", "version_conflict"]);
  });

  it("an empty edit changes nothing, not even the version", async () => {
    await repository.saveOrder(order, []);
    expect(await repository.updateOrderInputs(order.orderId, {}, { expectedVersion: 1 })).toEqual({ status: "ok", version: 1 });
  });
});
