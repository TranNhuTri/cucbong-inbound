import { orderDetailResponseSchema, settingsResponseSchema, updateSeoContentResponseSchema } from "@cucbong/core";
import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { buildHarness, type Harness, type Person } from "../../test/helpers/app";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildProducts } from "../parsers/1688/product-merge";

const { order } = parseOrder(loadOrderBody());
const { orderId } = order;
const products = buildProducts(order, []);
const first = products[0]!.productId;
const second = products[1]!.productId;
const name = "Kẹp tóc càng cua màu hồng dễ thương";
const description = "Kẹp tóc màu hồng. #keptoc #cangcua #phukien";

let h: Harness;
let staff: Person;
const patch = (productId: string, body: unknown, who: Person = staff, headers: Record<string, string> = h.web(who)) => h.app.request(`/api/products/${productId}/seo`, h.json(headers, "PATCH", body));
const detail = async () => orderDetailResponseSchema.parse(await (await h.app.request(`/api/orders/${orderId}`, { headers: h.web(staff) })).json());

beforeEach(async () => {
  h = await buildHarness();
  staff = await h.person("staff@example.com");
  await h.repo.saveOrder(order, []);
  await h.repo.saveProducts(products);
});

describe("GET /api/orders/:id", () => {
  it("has no seo entry for a product without content, and one with its warnings for a product that has content", async () => {
    expect((await detail()).seo ?? {}).toEqual({});
    await h.seo.saveContent({ productId: first, name, description, overwrite: false, now: h.clock.now });
    await h.seo.saveContent({ productId: second, name: "Kẹp tóc đẹp", description: "ngắn", overwrite: false, now: h.clock.now });
    const { seo } = await detail();
    expect(Object.keys(seo ?? {}).sort()).toEqual([first, second].sort());
    expect(seo?.[first]).toMatchObject({ productId: first, name, description, warnings: [] });
    expect(seo?.[second]?.warnings).toContain("name_too_short");
  });
});

describe("PATCH /api/products/:id/seo", () => {
  it("lets a person change one field, last write wins, and returns the warnings", async () => {
    await h.seo.saveContent({ productId: first, name, description, overwrite: false, now: h.clock.now });
    const response = await patch(first, { name: "Kẹp tóc ngắn quá" });
    expect(response.status).toBe(200);
    const { seo } = updateSeoContentResponseSchema.parse(await response.json());
    expect(seo).toMatchObject({ name: "Kẹp tóc ngắn quá", description });
    expect(seo.warnings).toContain("name_too_short");
    expect((await h.seo.getContent(first))?.name).toBe("Kẹp tóc ngắn quá");
  });

  it("creates content for a product that has none when both fields are sent, and refuses one field alone", async () => {
    expect((await patch(first, { description })).status).toBe(404);
    expect((await patch(first, { name, description })).status).toBe(200);
    expect((await h.seo.getContent(first))?.description).toBe(description);
  });

  it("refuses an empty change, a text over the limits, unknown fields and a product that does not exist", async () => {
    expect((await patch(first, {})).status).toBe(400);
    expect((await patch(first, { name: "x".repeat(121), description })).status).toBe(400);
    expect((await patch(first, { name, description: "x".repeat(3001) })).status).toBe(400);
    expect((await patch(first, { name, description, status: "approved" })).status).toBe(400);
    expect((await patch("no-such-product", { name, description })).status).toBe(404);
  });

  it("needs a web session with our Origin: no sign-in, the extension token, the MCP token and a foreign Origin are all refused", async () => {
    const path = `/api/products/${first}/seo`;
    expect((await h.app.request(path, h.json({ origin: "https://inbound.example.com" }, "PATCH", { name, description }))).status).toBe(401);
    expect((await patch(first, { name, description }, staff, { authorization: `Bearer ${staff.token}` })).status).toBe(401);
    expect((await patch(first, { name, description }, staff, { authorization: `Bearer ${staff.mcpToken}` })).status).toBe(401);
    expect((await patch(first, { name, description }, staff, { cookie: staff.cookie, origin: "https://evil.example" })).status).toBe(403);
    expect(await h.seo.getContent(first)).toBeUndefined();
  });
});

describe("shop info block and priority keywords in settings", () => {
  it("a manager saves them and everyone reads them; staff cannot change them", async () => {
    const boss = await h.person("boss@example.com", "manager");
    const put = (who: Person) => h.app.request("/api/settings", h.json(h.web(who), "PUT", { shopInfoBlock: "ĐỔI TRẢ TRONG 7 NGÀY", priorityKeywords: "kẹp tóc hàn quốc" }));
    expect((await put(staff)).status).toBe(403);
    expect((await put(boss)).status).toBe(200);
    const settings = settingsResponseSchema.parse(await (await h.app.request("/api/settings", { headers: h.web(staff) })).json());
    expect(settings).toMatchObject({ shopInfoBlock: "ĐỔI TRẢ TRONG 7 NGÀY", priorityKeywords: "kẹp tóc hàn quốc" });
  });

  it("saving only the exchange rate keeps both texts", async () => {
    const boss = await h.person("boss@example.com", "manager");
    await h.app.request("/api/settings", h.json(h.web(boss), "PUT", { shopInfoBlock: "BLOCK", priorityKeywords: "KEY" }));
    await h.app.request("/api/settings", h.json(h.web(boss), "PUT", { exchangeRate: 3700 }));
    const settings = settingsResponseSchema.parse(await (await h.app.request("/api/settings", { headers: h.web(boss) })).json());
    expect(settings).toMatchObject({ exchangeRate: 3700, shopInfoBlock: "BLOCK", priorityKeywords: "KEY" });
  });
});

describe("GET /api/orders/:id/export", () => {
  it("puts the saved SEO name and description, with the shop info block, in the order sheet", async () => {
    const boss = await h.person("boss@example.com", "manager");
    await h.app.request("/api/settings", h.json(h.web(boss), "PUT", { shopInfoBlock: "ĐỔI TRẢ TRONG 7 NGÀY" }));
    await h.seo.saveContent({ productId: first, name, description, overwrite: false, now: h.clock.now });
    const response = await h.app.request(`/api/orders/${orderId}/export`, { headers: h.web(staff) });
    expect(response.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()) as unknown as ExcelJS.Buffer);
    const sheet = workbook.getWorksheet("Raw")!;
    // The key/value rows above the table depend on the stored raw payload, so find the table by its header.
    let headerRow = 0;
    sheet.eachRow((row, number) => {
      if (row.getCell("B").value === "Tên gốc") headerRow = number;
    });
    const row = sheet.getRow(headerRow + 1 + order.lines.findIndex((line) => line.productId === first));
    expect(row.getCell("L").value).toBe(name);
    expect(row.getCell("M").value).toBe(`${description}\n\nĐỔI TRẢ TRONG 7 NGÀY`);
  });
});
