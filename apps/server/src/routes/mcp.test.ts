import { MCP_TOOL_NAMES } from "@cucbong/core";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { APP_HOST, APP_ORIGIN, buildHarness, type Harness, type Person } from "../../test/helpers/app";
import { hashToken } from "../auth/tokens";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildProducts } from "../parsers/1688/product-merge";

const { order } = parseOrder(loadOrderBody());
const { orderId } = order;
const first = buildProducts(order, [])[0]!.productId;
const URL_MCP = `${APP_ORIGIN}/mcp`;
const listTools = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };

let h: Harness;
let staff: Person;
let boss: Person;

const post = (headers: Record<string, string>, body: unknown = listTools) => h.app.request(URL_MCP, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

// The real client, going through the app's own request handler.
async function connect(who: Person): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(URL_MCP), {
    requestInit: { headers: { authorization: `Bearer ${who.mcpToken}`, host: APP_HOST } },
    fetch: async (input, init) => h.app.request(String(input), init),
  });
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

beforeEach(async () => {
  h = await buildHarness();
  staff = await h.person("staff@example.com");
  boss = await h.person("boss@example.com", "manager");
  await h.repo.saveOrder(order, []);
  await h.repo.saveProducts(buildProducts(order, []));
});

describe("POST /mcp authentication", () => {
  it("serves the four tools to a valid MCP token", async () => {
    const client = await connect(staff);
    expect((await client.listTools()).tools.map((tool) => tool.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());
  });

  it("answers 401 without a token, with a wrong one, or without the word Bearer", async () => {
    expect((await post({ "content-type": "application/json", host: APP_HOST })).status).toBe(401);
    expect((await post(h.mcp(staff, { authorization: "Bearer wrong" }))).status).toBe(401);
    expect((await post(h.mcp(staff, { authorization: staff.mcpToken }))).status).toBe(401);
  });

  it("checks the token before it reads the body: a bad body without a token is 401, with a token 400", async () => {
    expect((await post({ "content-type": "application/json", host: APP_HOST }, "{not json")).status).toBe(401);
    expect((await post(h.mcp(staff), "{not json")).status).toBe(400);
  });

  it("does not accept a web session cookie, so the CSRF Origin rule cannot be bypassed", async () => {
    const response = await post({ cookie: staff.cookie, "content-type": "application/json", host: APP_HOST, origin: APP_ORIGIN });
    expect(response.status).toBe(401);
  });

  it("does not accept the extension token, and the MCP token does not work on the extension's routes", async () => {
    expect((await post(h.mcp(staff, { authorization: `Bearer ${staff.token}` }))).status).toBe(401);
    const ingest = await h.app.request("/api/ingest", h.json({ authorization: `Bearer ${staff.mcpToken}` }, "POST", { type: "order" }));
    expect(ingest.status).toBe(401);
  });

  it("answers 401 once the token is revoked or the person is disabled", async () => {
    await h.accounts.revokeMcpToken(staff.user.id, h.clock.now);
    expect((await post(h.mcp(staff))).status).toBe(401);
    expect((await post(h.mcp(boss))).status).toBe(200);
    await h.accounts.updateUser(boss.user.id, { status: "disabled" }, h.clock.now);
    expect((await post(h.mcp(boss))).status).toBe(401);
  });

  it("records when the token was last used", async () => {
    await post(h.mcp(staff));
    const lastUsedAt = (await h.accounts.getMcpTokenInfo(staff.user.id))?.lastUsedAt;
    expect(new Date(lastUsedAt!).getTime()).toBe(h.clock.now.getTime());
  });
});

describe("POST /mcp transport rules", () => {
  it("rejects a Host header that is not ours", async () => {
    expect((await post(h.mcp(staff, { host: "evil.example.com" }))).status).toBe(403);
  });

  it("does not apply the web app's Origin check or CORS to /mcp, and does not answer GET or DELETE", async () => {
    expect((await post(h.mcp(staff, { origin: "https://elsewhere.example" }))).status).toBe(200);
    expect((await h.app.request(URL_MCP, { method: "GET", headers: h.mcp(staff) })).status).toBe(405);
    expect((await h.app.request(URL_MCP, { method: "DELETE", headers: h.mcp(staff) })).status).toBe(405);
  });

  it("refuses a body over the cap before parsing it", async () => {
    const response = await post(h.mcp(staff), JSON.stringify({ ...listTools, params: { pad: "x".repeat(2 * 1024 * 1024) } }));
    expect(response.status).toBe(413);
  });

  it("advertises no OAuth metadata", async () => {
    expect((await h.app.request(`${APP_ORIGIN}/.well-known/oauth-protected-resource`, { headers: { host: APP_HOST } })).status).not.toBe(200);
  });
});

describe("rate limit per token", () => {
  beforeEach(async () => {
    h = await buildHarness({ mcpRateLimit: { max: 3, windowMs: 60_000 } });
    staff = await h.person("staff@example.com");
    boss = await h.person("boss@example.com", "manager");
  });

  it("answers 429 over the limit, only for that token, and recovers after the window", async () => {
    for (let i = 0; i < 3; i++) expect((await post(h.mcp(staff))).status).toBe(200);
    const limited = await post(h.mcp(staff));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect((await post(h.mcp(boss))).status).toBe(200);
    h.clock.now = new Date(h.clock.now.getTime() + 61_000);
    expect((await post(h.mcp(staff))).status).toBe(200);
  });

  it("does not count requests that failed authentication against anyone", async () => {
    for (let i = 0; i < 5; i++) await post(h.mcp(staff, { authorization: "Bearer wrong" }));
    expect((await post(h.mcp(staff))).status).toBe(200);
  });
});

describe("logging", () => {
  it("logs tool names and ids only, never the token or the product text", async () => {
    const client = await connect(staff);
    const secretText = "NOIDUNG-BI-MAT-12345";
    await client.callTool({ name: "save_seo_content", arguments: { orderId, items: [{ productId: first, name: `${secretText} kẹp tóc càng cua màu hồng`, description: `${secretText} #a #b #c` }] } });
    const log = h.logs.join("\n");
    expect(log).toContain("save_seo_content");
    expect(log).toContain(staff.user.id);
    expect(log).not.toContain(staff.mcpToken);
    expect(log).not.toContain(hashToken(staff.mcpToken));
    expect(log).not.toContain("Bearer");
    expect(log).not.toContain(secretText);
  });

  it("logs a refused request without any token", async () => {
    await post(h.mcp(staff, { authorization: "Bearer made-up-secret" }));
    const log = h.logs.join("\n");
    expect(log).toContain("401");
    expect(log).not.toContain("made-up-secret");
  });
});
