import type { Product } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { parseOrder } from "../parsers/1688/order-parser";
import { openDatabase } from "./database";
import { createRepository, type Repository } from "./repository";
import { createSeoRepository, type SeoRepository } from "./seo-repository";

const { order } = parseOrder(loadOrderBody());
const t0 = new Date("2026-12-16T08:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);

let seo: SeoRepository;
let repository: Repository;
beforeEach(async () => {
  const db = await openDatabase(":memory:");
  seo = createSeoRepository(db);
  repository = createRepository(db);
});

const save = (productId: string, name: string, description: string, now = t0, overwrite = false) =>
  seo.saveContent({ productId, name, description, overwrite, now });

describe("saving SEO content", () => {
  it("saves new content and reads it back with exactly the five fields", async () => {
    expect(await save("p1", "Name", "Description")).toBe("saved");
    expect(await seo.getContent("p1")).toEqual({ productId: "p1", name: "Name", description: "Description", updatedAt: "2026-12-16T08:00:00Z" });
  });

  it("never replaces existing content without overwrite", async () => {
    await save("p1", "First", "First description");
    expect(await save("p1", "Second", "Second description", minutes(5))).toBe("already_has_content");
    expect(await seo.getContent("p1")).toMatchObject({ name: "First", description: "First description", updatedAt: "2026-12-16T08:00:00Z" });
  });

  it("replaces existing content with overwrite and moves updatedAt", async () => {
    await save("p1", "First", "First description");
    expect(await save("p1", "Second", "Second description", minutes(5), true)).toBe("saved");
    expect(await seo.getContent("p1")).toMatchObject({ name: "Second", description: "Second description", updatedAt: "2026-12-16T08:05:00Z" });
  });

  it("overwrite on a product without content just saves it", async () => {
    expect(await save("p1", "Name", "Description", t0, true)).toBe("saved");
    expect(await seo.getContent("p1")).toMatchObject({ name: "Name" });
  });

  it("keeps the original createdAt when overwritten", async () => {
    await save("p1", "First", "D1");
    await save("p1", "Second", "D2", minutes(5), true);
    expect(await seo.getCreatedAt("p1")).toBe("2026-12-16T08:00:00Z");
  });

  it("has no content for an unknown product", async () => {
    expect(await seo.getContent("nope")).toBeUndefined();
  });
});

describe("reading content for several products", () => {
  it("returns only the products that have content (a second order finds it, US-4.4)", async () => {
    await save("p1", "N1", "D1");
    await save("p3", "N3", "D3");
    const found = await seo.getContents(["p1", "p2", "p3"]);
    expect(Object.keys(found).sort()).toEqual(["p1", "p3"]);
    expect(found.p1?.name).toBe("N1");
  });

  it("returns an empty record for no ids", async () => {
    expect(await seo.getContents([])).toEqual({});
  });
});

describe("editing from the web", () => {
  it("changes only the given field and moves updatedAt", async () => {
    await save("p1", "Name", "Description");
    const updated = await seo.updateContent("p1", { description: "New description" }, minutes(3));
    expect(updated).toEqual({ productId: "p1", name: "Name", description: "New description", updatedAt: "2026-12-16T08:03:00Z" });
  });

  it("returns undefined for a product without content when only one field is given", async () => {
    expect(await seo.updateContent("p1", { name: "Name" }, t0)).toBeUndefined();
    expect(await seo.getContent("p1")).toBeUndefined();
  });

  it("creates the content when a person gives both fields for a product without it", async () => {
    expect(await seo.updateContent("p1", { name: "Name", description: "Description" }, t0)).toMatchObject({ name: "Name", description: "Description" });
  });
});

describe("re-import does not touch SEO content", () => {
  const product = (productId: string): Product => ({
    productId,
    name: "Product",
    unit: "pcs",
    minQuantity: 1,
    attributes: [],
    priceTiers: [],
    images: [],
    categoryIds: [],
    snapshotStatus: "found",
  });

  it("saving the same product again leaves product_seo unchanged", async () => {
    await repository.saveProducts([product("p1")]);
    await save("p1", "Name", "Description");
    await repository.saveProducts([{ ...product("p1"), name: "Renamed on 1688" }]);
    expect(await seo.getContent("p1")).toMatchObject({ name: "Name", description: "Description", updatedAt: "2026-12-16T08:00:00Z" });
  });

  it("re-importing the same order leaves product_seo unchanged", async () => {
    const productId = order.lines[0]!.productId;
    await repository.saveOrder(order, []);
    await save(productId, "Name", "Description");
    await repository.saveOrder(order, []);
    expect(await seo.getContent(productId)).toMatchObject({ name: "Name", description: "Description", updatedAt: "2026-12-16T08:00:00Z" });
  });

  it("deleting an order keeps the content of its products", async () => {
    const productId = order.lines[0]!.productId;
    await repository.saveOrder(order, []);
    await save(productId, "Name", "Description");
    expect(await repository.deleteOrder(order.orderId)).toBe(true);
    expect(await seo.getContent(productId)).toBeDefined();
  });
});
