import { getOrderProductsOutputSchema, saveSeoContentOutputSchema, seoContentViewSchema } from "@cucbong/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadOrderBody, loadSnapshotBody } from "../../test/helpers/fixtures";
import { openDatabase } from "../db/database";
import { createRepository, type Repository } from "../db/repository";
import { createSeoRepository, type SeoRepository } from "../db/seo-repository";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildProducts } from "../parsers/1688/product-merge";
import { parseSnapshot } from "../parsers/1688/snapshot-parser";
import { getProductsNeedingSeo, getSeoGuidelines, getSeoSettings, saveContent, updateContent, updateSeoSettings } from "./seo-service";
import { getSettings, updateSettings } from "./settings-service";

const { order } = parseOrder(loadOrderBody());
const { orderId } = order;
const products = buildProducts(order, []);
const first = products[0]!.productId;
const second = products[1]!.productId;
const snapshot = parseSnapshot(loadSnapshotBody()).product;
const name = "Kẹp tóc càng cua màu hồng";
const description = "Kẹp tóc màu hồng. #keptoc #cangcua #phukien";
const item = (productId: string) => ({ productId, name, description });

let repo: Repository;
let seo: SeoRepository;
beforeEach(async () => {
  const db = await openDatabase(":memory:");
  repo = createRepository(db);
  seo = createSeoRepository(db);
  await repo.saveOrder(order, []);
  await repo.saveProducts(products);
});

describe("getProductsNeedingSeo", () => {
  it("returns only distinct missing products with original variants and a line name when the snapshot is missing", async () => {
    await repo.saveProducts([{ ...snapshot, productId: first }]);
    await saveContent(repo, seo, orderId, [item(first)]);
    const missing = await getProductsNeedingSeo(repo, seo, orderId);
    expect(missing?.map((p) => p.productId)).toEqual(products.slice(1).map((p) => p.productId));
    const lines = order.lines.filter((line) => line.productId === second);
    expect(missing?.[0]).toEqual({
      productId: second,
      name: lines[0]!.name,
      attributes: [],
      variants: [...new Set(lines.map((line) => line.variant).filter(Boolean))],
    });
    const all = await getProductsNeedingSeo(repo, seo, orderId, false);
    expect(all?.[0]).toMatchObject({ productId: first, name: snapshot.name, attributes: snapshot.attributes });
    expect(getOrderProductsOutputSchema.safeParse({ orderId, products: all, truncated: false }).success).toBe(true);
  });

  it("distinguishes an unknown order from one with no missing products", async () => {
    expect(await getProductsNeedingSeo(repo, seo, "unknown")).toBeUndefined();
    await saveContent(repo, seo, orderId, products.map((p) => item(p.productId)));
    expect(await getProductsNeedingSeo(repo, seo, orderId)).toEqual([]);
  });
});

describe("AI saves", () => {
  it("keeps a manual edit after re-import unless overwrite is explicit", async () => {
    const manual = "Kẹp tóc do nhân viên chỉnh sửa";
    await updateContent(repo, seo, first, { name: manual, description });
    await repo.saveOrder(order, []);
    expect(await saveContent(repo, seo, orderId, [item(first)])).toEqual([{ productId: first, status: "already_has_content", warnings: [] }]);
    expect((await seo.getContent(first))?.name).toBe(manual);
    expect(await saveContent(repo, seo, orderId, [item(first)], true)).toEqual([{ productId: first, status: "saved", warnings: [] }]);
    expect((await seo.getContent(first))?.name).toBe(name);
  });

  it("rejects hard errors with actionable reasons, keeps old data and still saves a later item with soft warnings", async () => {
    await saveContent(repo, seo, orderId, [item(first)]);
    const third = products[2]!.productId;
    const results = await saveContent(repo, seo, orderId, [
      { ...item(first), name: "a".repeat(134) },
      { ...item(second), description: "中文" },
      { ...item(third), description: "Mẫu kẹp tóc" },
    ], true);
    expect(saveSeoContentOutputSchema.safeParse({ results }).success).toBe(true);
    expect(results[0]).toMatchObject({ productId: first, status: "rejected", warnings: ["name_too_long"], reason: expect.stringMatching(/134.*120.*14/) });
    expect(results[1]).toMatchObject({ status: "rejected", warnings: expect.arrayContaining(["contains_chinese"]) });
    expect(results[2]).toEqual({ productId: third, status: "saved", warnings: ["bad_hashtags"] });
    expect((await seo.getContent(first))?.name).toBe(name);
    expect(await seo.getContent(second)).toBeUndefined();
    expect((await seo.getContent(third))?.description).toBe("Mẫu kẹp tóc");
  });

  it("rejects a known product outside the order and never saves for an unknown order", async () => {
    await repo.saveProducts([{ ...snapshot, productId: "outside" }]);
    const results = await saveContent(repo, seo, orderId, [item("outside"), item(first)], true);
    expect(results[0]).toMatchObject({ status: "rejected", reason: expect.stringMatching(/đơn hàng/i) });
    expect(results[1]?.status).toBe("saved");
    expect((await saveContent(repo, seo, "unknown", [item(second)]))[0]?.status).toBe("rejected");
    expect(await seo.getContents(["outside", second])).toEqual({});
  });

  it("accepts ten items and rejects empty or oversized calls before any write", async () => {
    const ten = Array.from({ length: 10 }, () => item(first));
    await expect(saveContent(repo, seo, orderId, [])).rejects.toThrow();
    await expect(saveContent(repo, seo, orderId, [...ten, item(second)])).rejects.toThrow();
    expect(await seo.getContents([first, second])).toEqual({});
    const results = await saveContent(repo, seo, orderId, ten);
    expect(results).toHaveLength(10);
    expect(results.filter((result) => result.status === "saved")).toHaveLength(1);
  });

  it("isolates a failed write and keeps database details out of the result", async () => {
    vi.spyOn(seo, "saveContent").mockRejectedValueOnce(new Error("private database detail"));
    const results = await saveContent(repo, seo, orderId, [item(first), item(second)]);
    expect(results[0]).toMatchObject({ status: "rejected", reason: expect.any(String) });
    expect(JSON.stringify(results)).not.toContain("private database detail");
    expect(await seo.getContent(first)).toBeUndefined();
    expect(await seo.getContent(second)).toMatchObject(item(second));
  });

  it("stores the trimmed NFC text that passed length checks", async () => {
    const composed = "ế".repeat(120);
    await saveContent(repo, seo, orderId, [{ ...item(first), name: " " + composed.normalize("NFD"), description: description + " " }]);
    expect(await seo.getContent(first)).toMatchObject({ name: composed, description });
  });
});

describe("manual edits", () => {
  it("saves even with warnings and recomputes them on the full content after a partial edit", async () => {
    const created = await updateContent(repo, seo, first, { name: "Kẹp", description: "Màu hồng" });
    expect(seoContentViewSchema.safeParse(created).success).toBe(true);
    expect(created?.warnings).toEqual(["name_too_short", "bad_hashtags"]);
    const edited = await updateContent(repo, seo, first, { name });
    expect(edited).toMatchObject({ name, description: "Màu hồng", warnings: ["bad_hashtags"] });
    expect(await seo.getContent(first)).toMatchObject({ name, description: "Màu hồng" });
  });

  it("cannot create orphaned or incomplete content", async () => {
    expect(await updateContent(repo, seo, "unknown", { name, description })).toBeUndefined();
    expect(await updateContent(repo, seo, first, { name })).toBeUndefined();
    expect(await seo.getContents(["unknown", first])).toEqual({});
  });
});

describe("SEO settings", () => {
  it("shares partial changes with the settings service and only sends the keyword and remaining budget to the AI", async () => {
    const shopInfoBlock = "Đổi hàng trong 7 ngày";
    const priorityKeywords = "kẹp tóc nữ";
    await updateSettings(repo, { exchangeRate: 3700, shopInfoBlock });
    await updateSeoSettings(repo, { priorityKeywords });
    expect(await getSeoSettings(repo)).toEqual({ shopInfoBlock, priorityKeywords });
    expect(await getSettings(repo)).toMatchObject({ exchangeRate: 3700, shopInfoBlock, priorityKeywords });
    const { text } = await getSeoGuidelines(repo);
    expect(text).toContain(priorityKeywords);
    expect(text).toContain(String(3000 - shopInfoBlock.length - 2));
    expect(text).not.toContain(shopInfoBlock);
    await updateSettings(repo, { priorityKeywords: "" });
    expect((await getSeoGuidelines(repo)).text).not.toContain(priorityKeywords);
  });

  it("counts the block for AI and web checks but never appends it to stored content", async () => {
    await updateSeoSettings(repo, { shopInfoBlock: "Shop" });
    const long = "a".repeat(2995);
    const [result] = await saveContent(repo, seo, orderId, [{ ...item(first), description: long }, item(second)]);
    expect(result).toMatchObject({ status: "rejected", warnings: expect.arrayContaining(["description_too_long"]), reason: expect.stringContaining("3001") });
    expect(await seo.getContent(first)).toBeUndefined();
    expect((await seo.getContent(second))?.description).toBe(description);
    const manual = await updateContent(repo, seo, first, { name, description: long });
    expect(manual?.warnings).toContain("description_too_long");
    expect(manual?.description).toBe(long);
  });
});
