import { MAX_RESULT_CHARS, MCP_TOOL_NAMES } from "@cucbong/core";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { openDatabase } from "../db/database";
import { createRepository, type Repository } from "../db/repository";
import { createSeoRepository, type SeoRepository } from "../db/seo-repository";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildProducts } from "../parsers/1688/product-merge";
import { buildMcpServer } from "./server";

const { order } = parseOrder(loadOrderBody());
const { orderId } = order;
const products = buildProducts(order, []);
const first = products[0]!.productId;
const second = products[1]!.productId;
const good = (productId: string) => ({ productId, name: "Kẹp tóc càng cua màu hồng dễ thương", description: "Kẹp tóc màu hồng. #keptoc #cangcua #phukien" });

let repo: Repository;
let seo: SeoRepository;
let client: Client;

// A client wired straight to the server, with no HTTP in between.
async function connect(): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = buildMcpServer({ repo, seo, now: () => new Date("2026-12-20T08:00:00Z") });
  await server.connect(serverSide);
  const connected = new Client({ name: "test", version: "0.0.0" });
  await connected.connect(clientSide);
  return connected;
}

// Every tool answers with one text block holding JSON.
async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text: string }[]).map((block) => block.text).join("");
  return { isError: Boolean(result.isError), text, json: () => JSON.parse(text) };
}

beforeEach(async () => {
  const db = await openDatabase(":memory:");
  repo = createRepository(db);
  seo = createSeoRepository(db);
  await repo.saveOrder(order, []);
  await repo.saveProducts(products);
  client = await connect();
});

describe("tools", () => {
  it("lists exactly the four tools and nothing that deletes or changes users and settings", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());
  });

  it("lists the one prompt that bundles the steps for an order", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name)).toEqual(["write_seo_for_order"]);
    const prompt = await client.getPrompt({ name: "write_seo_for_order", arguments: { orderId } });
    const text = JSON.stringify(prompt.messages);
    for (const toolName of ["get_order_products", "get_seo_guidelines", "save_seo_content"]) expect(text).toContain(toolName);
    expect(text).toContain(orderId);
  });
});

describe("list_orders", () => {
  it("returns ids, dates and counts, with how many products still miss content", async () => {
    await call("save_seo_content", { orderId, items: [good(first)] });
    const { orders } = (await call("list_orders")).json();
    expect(orders).toEqual([{ orderId, paidAt: order.paidAt, productCount: products.length, missingCount: products.length - 1 }]);
  });

  it("applies the limit and refuses one out of range", async () => {
    expect((await call("list_orders", { limit: 1 })).json().orders).toHaveLength(1);
    expect((await call("list_orders", { limit: 51 })).isError).toBe(true);
  });
});

describe("get_order_products", () => {
  it("returns the missing products by default and all of them on request", async () => {
    await call("save_seo_content", { orderId, items: [good(first)] });
    const missing = (await call("get_order_products", { orderId })).json();
    expect(missing.products.map((p: { productId: string }) => p.productId)).not.toContain(first);
    expect(missing.truncated).toBe(false);
    const all = (await call("get_order_products", { orderId, onlyMissing: false })).json();
    expect(all.products).toHaveLength(products.length);
  });

  it("tells the AI when the order does not exist", async () => {
    const result = await call("get_order_products", { orderId: "nope" });
    expect(result.isError).toBe(true);
    expect(result.text).toContain("nope");
  });

  it("never returns more than the result limit and says it cut the list", async () => {
    // Only a product with a found snapshot is replaced when saved again.
    const huge = products.map((p) => ({ ...p, snapshotStatus: "found" as const, attributes: Array.from({ length: 400 }, (_, i) => ({ name: `Thuộc tính ${i}`, value: "x".repeat(200) })) }));
    await repo.saveProducts(huge);
    const result = await call("get_order_products", { orderId, onlyMissing: false });
    expect(result.text.length).toBeLessThanOrEqual(MAX_RESULT_CHARS);
    expect(result.json().truncated).toBe(true);
    expect(result.json().products.length).toBeGreaterThan(0);
  });
});

describe("get_seo_guidelines", () => {
  it("returns the rules text with the limits and the shop's priority keywords, but not the shop info block", async () => {
    await repo.setSetting("priority_keywords", "kẹp tóc hàn quốc");
    await repo.setSetting("shop_info_block", "ĐỔI TRẢ TRONG 7 NGÀY");
    const result = (await call("get_seo_guidelines")).json();
    expect(result.nameMaxLength).toBe(120);
    expect(result.descriptionMaxLength).toBe(3000);
    expect(result.text).toContain("kẹp tóc hàn quốc");
    expect(result.text).not.toContain("ĐỔI TRẢ TRONG 7 NGÀY");
  });
});

describe("save_seo_content", () => {
  it("saves a good item and keeps existing content unless overwrite is true", async () => {
    expect((await call("save_seo_content", { orderId, items: [good(first)] })).json().results[0].status).toBe("saved");
    const again = { ...good(first), name: "Tên khác hoàn toàn cho kẹp tóc càng cua" };
    expect((await call("save_seo_content", { orderId, items: [again] })).json().results[0].status).toBe("already_has_content");
    expect((await seo.getContent(first))?.name).toBe(good(first).name);
    expect((await call("save_seo_content", { orderId, items: [again], overwrite: true })).json().results[0].status).toBe("saved");
    expect((await seo.getContent(first))?.name).toBe(again.name);
  });

  it("rejects a bad item with a reason, stores nothing for it, and still saves the others", async () => {
    const bad = { productId: first, name: "短", description: "x" };
    const { results } = (await call("save_seo_content", { orderId, items: [bad, good(second)] })).json();
    expect(results[0].status).toBe("rejected");
    expect(results[0].reason).toBeTruthy();
    expect(results[1].status).toBe("saved");
    expect(await seo.getContent(first)).toBeUndefined();
  });

  it("refuses oversize input: more than 10 items, or a text over the request guard", async () => {
    const many = Array.from({ length: 11 }, () => good(first));
    expect((await call("save_seo_content", { orderId, items: many })).isError).toBe(true);
    const long = { ...good(first), description: "a".repeat(20_001) };
    expect((await call("save_seo_content", { orderId, items: [long] })).isError).toBe(true);
    expect(await seo.getContent(first)).toBeUndefined();
  });

  it("refuses unknown fields such as a status or a category", async () => {
    const result = await call("save_seo_content", { orderId, items: [{ ...good(first), category: "x" }] });
    expect(result.isError).toBe(true);
  });
});
