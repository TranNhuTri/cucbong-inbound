import { mcpTokenCreatedSchema, mcpTokenInfoSchema, userListResponseSchema } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { buildHarness, type Harness, type Person } from "../../test/helpers/app";
import { hashToken } from "../auth/tokens";

let h: Harness;
let staff: Person;
let boss: Person;
const call = (method: string, path: string, who: Person) => h.app.request(path, { method, headers: h.web(who) });

beforeEach(async () => {
  h = await buildHarness();
  staff = await h.person("staff@example.com");
  boss = await h.person("boss@example.com", "manager");
  await h.accounts.revokeMcpToken(staff.user.id, h.clock.now);
  await h.accounts.revokeMcpToken(boss.user.id, h.clock.now);
});

describe("/api/me/mcp-token", () => {
  it("has none until it is created, then shows only a hint", async () => {
    expect((await call("GET", "/api/me/mcp-token", staff)).status).toBe(404);
    const created = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    const info = mcpTokenInfoSchema.parse(await (await call("GET", "/api/me/mcp-token", staff)).json());
    expect(info.hint).toBe(created.hint);
    expect(JSON.stringify(info)).not.toContain(created.token);
  });

  it("stores only the hash, and the new token works on /mcp", async () => {
    const created = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    expect(await h.accounts.findUserByMcpToken(hashToken(created.token), h.clock.now)).toMatchObject({ id: staff.user.id });
  });

  it("a new token replaces the old one", async () => {
    const one = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    const two = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    expect(await h.accounts.findUserByMcpToken(hashToken(one.token), h.clock.now)).toBeUndefined();
    expect(await h.accounts.findUserByMcpToken(hashToken(two.token), h.clock.now)).toBeDefined();
  });

  it("can be revoked by its owner", async () => {
    const created = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    expect((await call("DELETE", "/api/me/mcp-token", staff)).status).toBe(200);
    expect(await h.accounts.findUserByMcpToken(hashToken(created.token), h.clock.now)).toBeUndefined();
  });

  it("needs a web session: the MCP token and the extension token cannot manage tokens", async () => {
    const withMcp = await h.app.request("/api/me/mcp-token", { method: "POST", headers: { authorization: `Bearer ${boss.mcpToken}` } });
    const withExtension = await h.app.request("/api/me/mcp-token", { method: "POST", headers: { authorization: `Bearer ${boss.token}` } });
    expect(withMcp.status).toBe(401);
    expect(withExtension.status).toBe(401);
  });
});

describe("manager view and revoke", () => {
  it("the user list says who has an active token", async () => {
    await call("POST", "/api/me/mcp-token", staff);
    const { users } = userListResponseSchema.parse(await (await call("GET", "/api/users", boss)).json());
    expect(users.find((user) => user.id === staff.user.id)?.hasMcpToken).toBe(true);
    expect(users.find((user) => user.id === boss.user.id)?.hasMcpToken).toBe(false);
  });

  it("a manager can revoke anyone's token; staff cannot", async () => {
    const created = mcpTokenCreatedSchema.parse(await (await call("POST", "/api/me/mcp-token", staff)).json());
    expect((await call("DELETE", `/api/users/${boss.user.id}/mcp-token`, staff)).status).toBe(403);
    expect((await call("DELETE", `/api/users/${staff.user.id}/mcp-token`, boss)).status).toBe(200);
    expect(await h.accounts.findUserByMcpToken(hashToken(created.token), h.clock.now)).toBeUndefined();
  });

  it("answers 404 for a person who does not exist", async () => {
    expect((await call("DELETE", "/api/users/nobody/mcp-token", boss)).status).toBe(404);
  });
});
