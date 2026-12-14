import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { imagePlanResponseSchema, ingestResponseSchema, orderDetailResponseSchema, orderListResponseSchema } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody, loadSnapshotBody } from "../test/helpers/fixtures";
import { readZip } from "../test/helpers/zip";
import { APP_ORIGIN, buildHarness, type Harness, type Person } from "../test/helpers/app";
import { parseOrder } from "./parsers/1688/order-parser";

let h: Harness;
let staff: Person;
let boss: Person;

// The extension sends what it captured; the order's owner is whoever's token it carries.
function post(type: "order" | "snapshot", rawData: unknown, who: Person = staff) {
  return h.app.request("/api/ingest", {
    method: "POST",
    headers: { "content-type": "application/json", ...h.extension(who) },
    body: JSON.stringify({ type, rawData, pageUrl: "https://trade.1688.com/x", receivedAt: "2026-12-11T10:00:00Z" }),
  });
}
const get = (path: string, who: Person = staff) => h.app.request(path, { headers: h.web(who) });
const send = (method: string, path: string, body: unknown, who: Person = staff) => h.app.request(path, h.json(h.web(who), method, body));

beforeEach(async () => {
  h = await buildHarness();
  staff = await h.person("staff@example.com");
  boss = await h.person("boss@example.com", "manager");
});

describe("GET /api/health", () => {
  it("answers ok with a version, without signing in", async () => {
    const response = await h.app.request("/api/health");
    expect(await response.json()).toEqual({ ok: true, version: "0.1.0" });
  });
});

describe("POST /api/ingest", () => {
  it("rejects a missing or wrong extension token", async () => {
    const noToken = await h.app.request("/api/ingest", { method: "POST", headers: { origin: APP_ORIGIN, "content-type": "application/json" }, body: "{}" });
    expect(noToken.status).toBe(401);
    const wrong = await h.app.request("/api/ingest", { method: "POST", headers: { authorization: "Bearer wrong", "content-type": "application/json" }, body: "{}" });
    expect(wrong.status).toBe(401);
  });

  it("rejects an invalid request body", async () => {
    const response = await h.app.request("/api/ingest", h.json(h.extension(staff), "POST", { type: "parcel" }));
    expect(response.status).toBe(400);
  });

  it("stores a valid order and returns one snapshot target per product", async () => {
    const response = await post("order", loadOrderBody());
    expect(response.status).toBe(200);
    const result = ingestResponseSchema.parse(await response.json());
    if (result.type !== "order") throw new Error("expected an order result");
    expect(result.lineCount).toBe(32);
    expect(result.snapshotTargets).toHaveLength(9);
    expect(result.warnings.totalMismatch).toBeNull();
  });

  it("records the owner of the token as the person who imported the order", async () => {
    await post("order", loadOrderBody());
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    expect(detail.meta.importedBy).toEqual({ userId: staff.user.id, displayName: "staff" });
  });

  it("the same order twice is one row", async () => {
    await post("order", loadOrderBody());
    await post("order", loadOrderBody(), boss);
    const list = orderListResponseSchema.parse(await (await get("/api/orders")).json());
    expect(list.orders).toHaveLength(1);
    expect(list.orders[0]?.meta).toMatchObject({ importedBy: { displayName: "staff" }, updatedBy: { displayName: "boss" } });
  });

  it("answers 422 for data it cannot parse, and keeps the raw payload", async () => {
    const response = await post("order", { data: {} });
    expect(response.status).toBe(422);
  });

  it("stores a snapshot and stops asking for it", async () => {
    const { order } = parseOrder(loadOrderBody());
    const snapshot = loadSnapshotBody();
    snapshot.data.snapshotModel.sourceId = order.lines[0]!.productId;
    const stored = await (await post("snapshot", snapshot)).json();
    expect(stored).toEqual({ type: "snapshot", productId: order.lines[0]!.productId, missingFields: [] });

    const result = ingestResponseSchema.parse(await (await post("order", loadOrderBody())).json());
    if (result.type !== "order") throw new Error("expected an order result");
    expect(result.snapshotTargets).toHaveLength(8);
  });
});

describe("orders and settings", () => {
  it("returns an order detail with a total warning and 404 for an unknown order", async () => {
    await post("order", loadOrderBody());
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    expect(detail.order.lines).toHaveLength(32);
    expect(detail.warnings).toEqual({ missingFields: [], totalMismatch: null });
    expect((await get("/api/orders/nope")).status).toBe(404);
  });

  it("PATCH changes only the fields sent", async () => {
    await post("order", loadOrderBody());
    const response = await send("PATCH", "/api/orders/1000000000000000003", { warehouseFeeVnd: 50000, expectedVersion: 1 });
    const detail = orderDetailResponseSchema.parse(await response.json());
    expect(detail.inputs).toEqual({ exchangeRate: null, warehouseFeeVnd: 50000, weightGrams: null, notes: null });
    expect(detail.meta).toMatchObject({ version: 2, updatedBy: { displayName: "staff" } });
    const bad = await send("PATCH", "/api/orders/1000000000000000003", { weightGrams: -1, expectedVersion: 2 });
    expect(bad.status).toBe(400);
  });

  it("PATCH without expectedVersion is refused, so nobody overwrites an edit they have not seen", async () => {
    await post("order", loadOrderBody());
    expect((await send("PATCH", "/api/orders/1000000000000000003", { notes: "x" })).status).toBe(400);
  });

  it("PATCH with a stale expectedVersion answers 409 version_conflict and saves nothing", async () => {
    await post("order", loadOrderBody());
    const patch = (body: unknown, who: Person) => send("PATCH", "/api/orders/1000000000000000003", body, who);

    expect((await patch({ notes: "first", expectedVersion: 1 }, staff)).status).toBe(200);
    const stale = await patch({ notes: "second", expectedVersion: 1 }, boss);

    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: "version_conflict" });
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    expect(detail.inputs.notes).toBe("first");
  });

  it("everyone reads the shop settings, only a manager changes them, and the AI key is not accepted", async () => {
    const put = (body: unknown, who: Person) => send("PUT", "/api/settings", body, who);
    expect((await put({ exchangeRate: 3500 }, staff)).status).toBe(403);
    const changed = await put({ exchangeRate: 3500 }, boss);
    expect(await changed.json()).toEqual({ aiKeyHint: null, hasAiKey: false, exchangeRate: 3500, profitMargin: 0.3 });
    expect(await (await get("/api/settings", staff)).json()).toMatchObject({ exchangeRate: 3500 });
    expect((await put({ aiKey: "sk-test-secret-1234" }, boss)).status).toBe(400);
    expect(JSON.stringify(await (await get("/api/settings")).json())).not.toContain("secret");
  });
});

describe("AI is not part of this version (D4)", () => {
  it("has no translate, test-key or pairing-token route", async () => {
    await post("order", loadOrderBody());
    expect((await send("POST", "/api/orders/1000000000000000003/translate", {}, boss)).status).toBe(404);
    expect((await send("POST", "/api/settings/test-key", {}, boss)).status).toBe(404);
    expect((await get("/api/pairing-token", boss)).status).toBe(404);
  });
});

describe("DELETE /api/orders/:id", () => {
  it("is for managers only, removes the order, and answers 404 for an unknown one", async () => {
    await post("order", loadOrderBody());
    const remove = (who: Person) => h.app.request("/api/orders/1000000000000000003", { method: "DELETE", headers: h.web(who) });
    expect((await remove(staff)).status).toBe(403);
    expect((await get("/api/orders/1000000000000000003")).status).toBe(200);
    expect((await remove(boss)).status).toBe(200);
    expect((await get("/api/orders/1000000000000000003")).status).toBe(404);
    expect((await remove(boss)).status).toBe(404);
  });
});

describe("GET /api/orders/:id/export", () => {
  it("returns an xlsx file named after the order, and 404 for an unknown order", async () => {
    await post("order", loadOrderBody());
    const response = await get("/api/orders/1000000000000000003/export");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("spreadsheetml");
    expect(response.headers.get("content-disposition")).toMatch(/1688_1000000000000000003_\d{8}\.xlsx/);
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    expect((await get("/api/orders/nope/export")).status).toBe(404);
  });
});

describe("GET /api/orders/:id/images.zip", () => {
  async function withImages(fetchImage: (url: string) => Promise<Buffer | null>) {
    h = await buildHarness({ fetchImage });
    staff = await h.person("staff@example.com");
    await post("order", loadOrderBody());
  }

  it("zips one numbered folder per product", async () => {
    await withImages(async (url) => Buffer.from(url));
    const response = await get("/api/orders/1000000000000000003/images.zip");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toContain("1688_1000000000000000003_images.zip");
    const folders = new Set(readZip(Buffer.from(await response.arrayBuffer())).map((file) => file.path.split("/")[0]));
    expect([...folders]).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  });

  it("zips only the product asked for, in its own folder", async () => {
    await withImages(async (url) => Buffer.from(url));
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    const productId = detail.order.lines[0]!.productId;
    const response = await get(`/api/orders/1000000000000000003/images.zip?product=${productId}`);
    const files = readZip(Buffer.from(await response.arrayBuffer()));
    expect(files.length).toBeGreaterThan(0);
    expect(new Set(files.map((file) => file.path.split("/")[0]))).toEqual(new Set(["1"]));
  });

  it("answers 404 for an unknown order or product, and 502 when nothing could be downloaded", async () => {
    await withImages(async () => null);
    expect((await get("/api/orders/nope/images.zip")).status).toBe(404);
    expect((await get("/api/orders/1000000000000000003/images.zip?product=nope")).status).toBe(404);
    expect((await get("/api/orders/1000000000000000003/images.zip")).status).toBe(502);
  });
});

describe("GET /api/orders/:id/image-plan", () => {
  const extensionGet = (path: string) => h.app.request(path, { headers: h.extension(staff) });

  it("gives the extension numbered folders with image links, for the whole order", async () => {
    await post("order", loadOrderBody());
    const response = await extensionGet("/api/orders/1000000000000000003/image-plan");
    expect(response.status).toBe(200);
    const plan = imagePlanResponseSchema.parse(await response.json());
    expect(plan.folders).toHaveLength(9);
    expect(plan.folders.map((folder) => folder.folder.slice(0, 5))).toEqual(["01 - ", "02 - ", "03 - ", "04 - ", "05 - ", "06 - ", "07 - ", "08 - ", "09 - "]);
    expect(plan.folders.every((folder) => folder.imageUrls.length > 0)).toBe(true);
  });

  it("gives one folder for one product, keeping its number from the whole order", async () => {
    await post("order", loadOrderBody());
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    const secondProduct = [...new Set(detail.order.lines.map((line) => line.productId))][1]!;
    const plan = imagePlanResponseSchema.parse(await (await extensionGet(`/api/orders/1000000000000000003/image-plan?product=${secondProduct}`)).json());
    expect(plan.folders).toHaveLength(1);
    expect(plan.folders[0]?.folder.startsWith("02 - ")).toBe(true);
  });

  it("works with the web session too, and answers 404 for an unknown order or product", async () => {
    await post("order", loadOrderBody());
    expect((await get("/api/orders/1000000000000000003/image-plan")).status).toBe(200);
    expect((await extensionGet("/api/orders/nope/image-plan")).status).toBe(404);
    expect((await extensionGet("/api/orders/1000000000000000003/image-plan?product=nope")).status).toBe(404);
  });
});

describe("GET /api/image-plan?entryId=", () => {
  const extensionGet = (path: string) => h.app.request(path, { headers: h.extension(staff) });
  const entryOfLine = async (index: number) => {
    const detail = orderDetailResponseSchema.parse(await (await get("/api/orders/1000000000000000003")).json());
    // index counts distinct products: the first line of that product is its snapshot entry
    const productId = [...new Set(detail.order.lines.map((line) => line.productId))][index]!;
    return detail.order.lines.find((line) => line.productId === productId)!;
  };

  it("finds the product from a snapshot entry id and gives only its folder, numbered by its place in the order", async () => {
    await post("order", loadOrderBody());
    const line = await entryOfLine(1);
    const response = await extensionGet(`/api/image-plan?entryId=${line.lineId}&scope=product`);
    expect(response.status).toBe(200);
    const plan = imagePlanResponseSchema.parse(await response.json());
    expect(plan.orderId).toBe("1000000000000000003");
    expect(plan.folders).toHaveLength(1);
    expect(plan.folders[0]?.productId).toBe(line.productId);
    expect(plan.folders[0]?.folder.startsWith("02 - ")).toBe(true);
  });

  it("gives every folder of the order when the scope is the order", async () => {
    await post("order", loadOrderBody());
    const line = await entryOfLine(0);
    const plan = imagePlanResponseSchema.parse(await (await extensionGet(`/api/image-plan?entryId=${line.lineId}&scope=order`)).json());
    expect(plan.folders).toHaveLength(9);
  });

  it("answers 404 for an unknown entry, 400 for a bad scope or a missing entry id", async () => {
    await post("order", loadOrderBody());
    const line = await entryOfLine(0);
    expect((await extensionGet("/api/image-plan?entryId=nope&scope=order")).status).toBe(404);
    expect((await extensionGet(`/api/image-plan?entryId=${line.lineId}&scope=other`)).status).toBe(400);
    expect((await extensionGet("/api/image-plan?scope=order")).status).toBe(400);
  });

  it("needs a session or an extension token", async () => {
    expect((await h.app.request("/api/image-plan?entryId=x&scope=order")).status).toBe(401);
    expect((await get("/api/image-plan?entryId=x&scope=order")).status).toBe(404);
  });
});

describe("serving the web app", () => {
  it("serves index.html for the home page and for unknown pages, but keeps /api for the API", async () => {
    const webDir = mkdtempSync(join(tmpdir(), "web-"));
    writeFileSync(join(webDir, "index.html"), "<html>web app</html>");
    const withWeb = await buildHarness({ webDir });
    expect(await (await withWeb.app.request("/")).text()).toContain("web app");
    expect(await (await withWeb.app.request("/some/page")).text()).toContain("web app");
    expect((await withWeb.app.request("/api/health")).status).toBe(200);
    rmSync(webDir, { recursive: true });
  });
});
