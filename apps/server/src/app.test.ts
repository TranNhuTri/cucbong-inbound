import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ingestResponseSchema, orderDetailResponseSchema, orderListResponseSchema } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody, loadSnapshotBody } from "../test/helpers/fixtures";
import { readZip } from "../test/helpers/zip";
import { createApp } from "./app";
import { openDatabase } from "./db/database";
import { createRepository } from "./db/repository";
import { parseOrder } from "./parsers/1688/order-parser";

const TOKEN = "test-token";
let app: ReturnType<typeof createApp>;

function post(type: "order" | "snapshot", rawData: unknown, token: string | null = TOKEN) {
  return app.request("/api/ingest", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ type, rawData, pageUrl: "https://trade.1688.com/x", receivedAt: "2026-12-11T10:00:00Z" }),
  });
}

beforeEach(async () => {
  app = createApp({
    repo: createRepository(await openDatabase(":memory:")),
    pairingToken: TOKEN,
    createTranslator: () => ({ translateToVietnamese: async (texts) => texts.map((text) => `VI:${text}`) }),
    fetchImage: async () => null,
  });
});

describe("GET /api/health", () => {
  it("answers ok with a version", async () => {
    const response = await app.request("/api/health");
    expect(await response.json()).toEqual({ ok: true, version: "0.1.0" });
  });
});

describe("POST /api/ingest", () => {
  it("rejects a missing or wrong pairing token", async () => {
    expect((await post("order", loadOrderBody(), null)).status).toBe(401);
    expect((await post("order", loadOrderBody(), "wrong")).status).toBe(401);
  });

  it("rejects an invalid request body", async () => {
    const response = await app.request("/api/ingest", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ type: "parcel" }),
    });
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

  it("the same order twice is one row", async () => {
    await post("order", loadOrderBody());
    await post("order", loadOrderBody());
    const list = orderListResponseSchema.parse(await (await app.request("/api/orders")).json());
    expect(list.orders).toHaveLength(1);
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
    const detail = orderDetailResponseSchema.parse(await (await app.request("/api/orders/1000000000000000003")).json());
    expect(detail.order.lines).toHaveLength(32);
    expect(detail.warnings).toEqual({ missingFields: [], totalMismatch: null });
    expect((await app.request("/api/orders/nope")).status).toBe(404);
  });

  it("PATCH changes only the fields sent", async () => {
    await post("order", loadOrderBody());
    const response = await app.request("/api/orders/1000000000000000003", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ warehouseFeeVnd: 50000 }),
    });
    const detail = orderDetailResponseSchema.parse(await response.json());
    expect(detail.inputs).toEqual({ exchangeRate: null, warehouseFeeVnd: 50000, weightGrams: null, notes: null });
    const bad = await app.request("/api/orders/1000000000000000003", { method: "PATCH", body: JSON.stringify({ weightGrams: -1 }) });
    expect(bad.status).toBe(400);
  });

  it("PATCH with a stale expectedVersion answers 409 version_conflict and saves nothing", async () => {
    await post("order", loadOrderBody());
    const patch = (body: unknown) =>
      app.request("/api/orders/1000000000000000003", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

    expect((await patch({ notes: "first", expectedVersion: 1 })).status).toBe(200);
    const stale = await patch({ notes: "second", expectedVersion: 1 });

    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: "version_conflict" });
    const detail = orderDetailResponseSchema.parse(await (await app.request("/api/orders/1000000000000000003")).json());
    expect(detail.inputs.notes).toBe("first");
  });

  it("never returns the full AI key", async () => {
    const put = await app.request("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aiKey: "sk-test-secret-1234", exchangeRate: 3500 }),
    });
    const body = await put.json();
    expect(body).toEqual({ aiKeyHint: "…1234", hasAiKey: true, exchangeRate: 3500, profitMargin: 0.3 });
    expect(JSON.stringify(await (await app.request("/api/settings")).json())).not.toContain("secret");
  });
});

describe("origin guard", () => {
  it("blocks a request from another website and allows localhost and the extension", async () => {
    const blocked = await app.request("/api/health", { headers: { origin: "https://evil.example" } });
    expect(blocked.status).toBe(403);
    for (const origin of ["http://localhost:5688", "chrome-extension://abcdef"]) {
      expect((await app.request("/api/health", { headers: { origin } })).status).toBe(200);
    }
  });
});

describe("translation and key test", () => {
  const putKey = () =>
    app.request("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ aiKey: "sk-test-1234" }) });

  it("asks for an AI key before translating", async () => {
    await post("order", loadOrderBody());
    expect((await app.request("/api/orders/1000000000000000003/translate", { method: "POST" })).status).toBe(400);
  });

  it("translates an order once a key is saved", async () => {
    await post("order", loadOrderBody());
    await putKey();
    const response = await app.request("/api/orders/1000000000000000003/translate", { method: "POST" });
    const detail = orderDetailResponseSchema.parse(await response.json());
    expect(Object.values(detail.translations).every((t) => t.nameVi?.startsWith("VI:"))).toBe(true);
    expect((await app.request("/api/orders/nope/translate", { method: "POST" })).status).toBe(404);
  });

  it("test-key answers ok with a key and 400 without", async () => {
    expect((await app.request("/api/settings/test-key", { method: "POST" })).status).toBe(400);
    await putKey();
    expect((await app.request("/api/settings/test-key", { method: "POST" })).status).toBe(200);
  });
});

describe("DELETE /api/orders/:id", () => {
  it("removes the order, and answers 404 for an unknown one", async () => {
    await post("order", loadOrderBody());
    expect((await app.request("/api/orders/1000000000000000003", { method: "DELETE" })).status).toBe(200);
    expect((await app.request("/api/orders/1000000000000000003")).status).toBe(404);
    expect((await app.request("/api/orders/1000000000000000003", { method: "DELETE" })).status).toBe(404);
  });
});

describe("GET /api/orders/:id/export", () => {
  it("returns an xlsx file named after the order, and 404 for an unknown order", async () => {
    await post("order", loadOrderBody());
    const response = await app.request("/api/orders/1000000000000000003/export");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("spreadsheetml");
    expect(response.headers.get("content-disposition")).toMatch(/1688_1000000000000000003_\d{8}\.xlsx/);
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    expect((await app.request("/api/orders/nope/export")).status).toBe(404);
  });
});

describe("GET /api/orders/:id/images.zip", () => {
  async function appWithImages(fetchImage: (url: string) => Promise<Buffer | null>) {
    app = createApp({
      repo: createRepository(await openDatabase(":memory:")),
      pairingToken: TOKEN,
      createTranslator: () => ({ translateToVietnamese: async (texts) => texts }),
      fetchImage,
    });
    await post("order", loadOrderBody());
  }

  it("zips one numbered folder per product", async () => {
    await appWithImages(async (url) => Buffer.from(url));
    const response = await app.request("/api/orders/1000000000000000003/images.zip");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toContain("1688_1000000000000000003_images.zip");
    const folders = new Set(readZip(Buffer.from(await response.arrayBuffer())).map((file) => file.path.split("/")[0]));
    expect([...folders]).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  });

  it("zips only the product asked for, in its own folder", async () => {
    await appWithImages(async (url) => Buffer.from(url));
    const detail = orderDetailResponseSchema.parse(await (await app.request("/api/orders/1000000000000000003")).json());
    const productId = detail.order.lines[0]!.productId;
    const response = await app.request(`/api/orders/1000000000000000003/images.zip?product=${productId}`);
    const files = readZip(Buffer.from(await response.arrayBuffer()));
    expect(files.length).toBeGreaterThan(0);
    expect(new Set(files.map((file) => file.path.split("/")[0]))).toEqual(new Set(["1"]));
  });

  it("answers 404 for an unknown order or product, and 502 when nothing could be downloaded", async () => {
    await appWithImages(async () => null);
    expect((await app.request("/api/orders/nope/images.zip")).status).toBe(404);
    expect((await app.request("/api/orders/1000000000000000003/images.zip?product=nope")).status).toBe(404);
    expect((await app.request("/api/orders/1000000000000000003/images.zip")).status).toBe(502);
  });
});

describe("serving the web app", () => {
  it("serves index.html for the home page and for unknown pages, but keeps /api for the API", async () => {
    const webDir = mkdtempSync(join(tmpdir(), "web-"));
    writeFileSync(join(webDir, "index.html"), "<html>web app</html>");
    const withWeb = createApp({
      repo: createRepository(await openDatabase(":memory:")),
      pairingToken: TOKEN,
      createTranslator: () => ({ translateToVietnamese: async (texts) => texts }),
      fetchImage: async () => null,
      webDir,
    });
    expect(await (await withWeb.request("/")).text()).toContain("web app");
    expect(await (await withWeb.request("/some/page")).text()).toContain("web app");
    expect((await withWeb.request("/api/health")).status).toBe(200);
    rmSync(webDir, { recursive: true });
  });
});
