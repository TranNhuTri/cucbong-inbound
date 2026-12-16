import { describe, expect, it } from "vitest";
import { MAX_SAVE_ITEMS } from "./limits";
import {
  getOrderProductsInputSchema,
  getOrderProductsOutputSchema,
  getSeoGuidelinesInputSchema,
  getSeoGuidelinesOutputSchema,
  listOrdersInputSchema,
  listOrdersOutputSchema,
  MCP_TOOL_NAMES,
  saveSeoContentInputSchema,
  saveSeoContentOutputSchema,
} from "./tools";

const item = { productId: "p1", name: "Kẹp tóc nơ đen", description: "Kẹp tóc nơ đen, chất liệu vải.\n#kep #phukientoc #no" };

describe("MCP_TOOL_NAMES", () => {
  it("is exactly the four tools: no delete, no settings, no user tools", () => {
    expect([...MCP_TOOL_NAMES]).toEqual(["list_orders", "get_order_products", "get_seo_guidelines", "save_seo_content"]);
  });
});

describe("listOrders", () => {
  it("defaults limit to 10 and bounds it to 1-50", () => {
    expect(listOrdersInputSchema.parse({}).limit).toBe(10);
    expect(listOrdersInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(listOrdersInputSchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(listOrdersInputSchema.safeParse({ limit: 50 }).success).toBe(true);
  });

  it("returns ids, date and counts only", () => {
    const out = { orders: [{ orderId: "o1", paidAt: "2026-12-10T03:00:00Z", productCount: 12, missingCount: 5 }] };
    expect(listOrdersOutputSchema.safeParse(out).success).toBe(true);
    expect(listOrdersOutputSchema.safeParse({ orders: [{ ...out.orders[0], phone: "0900" }] }).success).toBe(false);
  });
});

describe("getOrderProducts", () => {
  it("defaults onlyMissing to true and needs an orderId", () => {
    expect(getOrderProductsInputSchema.parse({ orderId: "o1" }).onlyMissing).toBe(true);
    expect(getOrderProductsInputSchema.parse({ orderId: "o1", onlyMissing: false }).onlyMissing).toBe(false);
    expect(getOrderProductsInputSchema.safeParse({}).success).toBe(false);
  });

  it("returns name, attributes and variants, and has no category", () => {
    const product = { productId: "p1", name: "原名", attributes: [{ name: "材质", value: "塑料" }], variants: ["黑色", "白色"] };
    const out = { orderId: "o1", products: [product], truncated: false };
    expect(getOrderProductsOutputSchema.safeParse(out).success).toBe(true);
    expect(getOrderProductsOutputSchema.safeParse({ ...out, products: [{ ...product, category: "gifts" }] }).success).toBe(false);
  });

  it("rejects an attribute with an empty name", () => {
    const bad = { orderId: "o1", truncated: false, products: [{ productId: "p1", name: "x", attributes: [{ name: "", value: "v" }], variants: [] }] };
    expect(getOrderProductsOutputSchema.safeParse(bad).success).toBe(false);
  });
});

describe("getSeoGuidelines", () => {
  it("takes no input", () => {
    expect(getSeoGuidelinesInputSchema.safeParse({}).success).toBe(true);
    expect(getSeoGuidelinesInputSchema.safeParse({ category: "gifts" }).success).toBe(false);
  });

  it("returns the text and both limits", () => {
    expect(getSeoGuidelinesOutputSchema.safeParse({ text: "Rules", nameMaxLength: 120, descriptionMaxLength: 3000 }).success).toBe(true);
    expect(getSeoGuidelinesOutputSchema.safeParse({ text: "", nameMaxLength: 120, descriptionMaxLength: 3000 }).success).toBe(false);
  });
});

describe("saveSeoContent input", () => {
  const input = (count: number) => ({ orderId: "o1", items: Array.from({ length: count }, (_, i) => ({ ...item, productId: `p${i}` })) });

  it("accepts 1 to 10 items and rejects 0 and 11", () => {
    expect(MAX_SAVE_ITEMS).toBe(10);
    expect(saveSeoContentInputSchema.safeParse(input(1)).success).toBe(true);
    expect(saveSeoContentInputSchema.safeParse(input(10)).success).toBe(true);
    expect(saveSeoContentInputSchema.safeParse(input(0)).success).toBe(false);
    expect(saveSeoContentInputSchema.safeParse(input(11)).success).toBe(false);
  });

  it("defaults overwrite to false", () => {
    expect(saveSeoContentInputSchema.parse(input(1)).overwrite).toBe(false);
    expect(saveSeoContentInputSchema.parse({ ...input(1), overwrite: true }).overwrite).toBe(true);
  });

  it("is strict: an item cannot carry status, category or author", () => {
    for (const extra of [{ status: "approved" }, { category: "gifts" }, { createdBy: "u1" }]) {
      expect(saveSeoContentInputSchema.safeParse({ orderId: "o1", items: [{ ...item, ...extra }] }).success).toBe(false);
    }
    expect(saveSeoContentInputSchema.safeParse({ ...input(1), approve: true }).success).toBe(false);
  });

  it("leaves content problems to per-item checks: Chinese text, no hashtags and an over-limit name still parse", () => {
    const odd = { orderId: "o1", items: [{ productId: "p1", name: "中文名称", description: "没有标签" }] };
    expect(saveSeoContentInputSchema.safeParse(odd).success).toBe(true);
    const tooLong = { orderId: "o1", items: [{ ...item, name: "a".repeat(121) }, item] };
    expect(saveSeoContentInputSchema.safeParse(tooLong).success).toBe(true);
  });

  it("still caps the size of the request (one item cannot carry a huge text)", () => {
    expect(saveSeoContentInputSchema.safeParse({ orderId: "o1", items: [{ ...item, description: "a".repeat(20001) }] }).success).toBe(false);
    expect(saveSeoContentInputSchema.safeParse({ orderId: "o1", items: [{ ...item, name: "a".repeat(1001) }] }).success).toBe(false);
  });
});

describe("saveSeoContent output", () => {
  it("has one result per item with status, warnings and an optional reason", () => {
    const out = {
      results: [
        { productId: "p1", status: "saved", warnings: [] },
        { productId: "p2", status: "already_has_content", warnings: [] },
        { productId: "p3", status: "rejected", warnings: ["name_too_long"], reason: "Name is 130 characters, the limit is 120." },
      ],
    };
    expect(saveSeoContentOutputSchema.safeParse(out).success).toBe(true);
  });

  it("rejects an unknown status or warning code", () => {
    expect(saveSeoContentOutputSchema.safeParse({ results: [{ productId: "p1", status: "approved", warnings: [] }] }).success).toBe(false);
    expect(saveSeoContentOutputSchema.safeParse({ results: [{ productId: "p1", status: "saved", warnings: ["nope"] }] }).success).toBe(false);
  });
});
