import { extensionTokenCreatedSchema, extensionTokenInfoSchema, inviteLinkResponseSchema, sessionResponseSchema, snapshotLockSchema, userListResponseSchema } from "@cucbong/core";
import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../test/helpers/fixtures";
import { APP_ORIGIN, buildHarness, type Harness, type Person } from "../test/helpers/app";
import { RATE_LIMIT } from "./services/auth-service";

let h: Harness;
let staff: Person;
let boss: Person;

const webJson = (method: string, path: string, body: unknown, who: Person) => h.app.request(path, h.json(h.web(who), method, body));
const anonymousJson = (path: string, body: unknown, headers: Record<string, string> = { origin: APP_ORIGIN }) => h.app.request(path, h.json(headers, "POST", body));
const cookieOf = (response: Response) => response.headers.get("set-cookie") ?? "";

beforeEach(async () => {
  h = await buildHarness();
  staff = await h.person("staff@example.com");
  boss = await h.person("boss@example.com", "manager");
});

describe("who may call what", () => {
  const routes: [method: string, path: string][] = [
    ["GET", "/api/orders"],
    ["GET", "/api/orders/x"],
    ["PATCH", "/api/orders/x"],
    ["DELETE", "/api/orders/x"],
    ["GET", "/api/orders/x/export"],
    ["GET", "/api/orders/x/images.zip"],
    ["GET", "/api/orders/x/image-plan"],
    ["GET", "/api/settings"],
    ["PUT", "/api/settings"],
    ["GET", "/api/users"],
    ["POST", "/api/users"],
    ["PATCH", "/api/users/x"],
    ["POST", "/api/users/x/invite"],
    ["DELETE", "/api/users/x/invite"],
    ["GET", "/api/me"],
    ["POST", "/api/me/extension-token"],
    ["GET", "/api/me/extension-token"],
    ["DELETE", "/api/me/extension-token"],
    ["GET", "/api/snapshot-lock"],
    ["POST", "/api/snapshot-lock"],
    ["DELETE", "/api/snapshot-lock"],
    ["DELETE", "/api/snapshot-lock/force"],
    ["POST", "/api/ingest"],
  ];

  it.each(routes)("%s %s answers 401 without signing in", async (method, path) => {
    const response = await h.app.request(path, { method, headers: { origin: APP_ORIGIN, "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "unauthorized" });
  });

  it("staff get 403 on every manager route", async () => {
    const managerRoutes: [string, string][] = [
      ["PUT", "/api/settings"],
      ["DELETE", "/api/orders/x"],
      ["GET", "/api/users"],
      ["POST", "/api/users"],
      ["PATCH", "/api/users/x"],
      ["POST", "/api/users/x/invite"],
      ["DELETE", "/api/users/x/invite"],
      ["DELETE", "/api/snapshot-lock/force"],
    ];
    for (const [method, path] of managerRoutes) {
      const response = await h.app.request(path, { method, headers: h.web(staff, { "content-type": "application/json" }), body: method === "GET" ? undefined : "{}" });
      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });

  it("the extension token works only where the extension needs it", async () => {
    const withToken = (method: string, path: string) => h.app.request(path, { method, headers: h.extension(staff, { "content-type": "application/json" }), body: method === "GET" ? undefined : "{}" });
    for (const [method, path] of [["GET", "/api/orders"], ["GET", "/api/me"], ["GET", "/api/users"], ["PUT", "/api/settings"], ["POST", "/api/me/extension-token"]] as const) {
      expect((await withToken(method, path)).status, `${method} ${path}`).toBe(401);
    }
    expect((await withToken("GET", "/api/snapshot-lock")).status).toBe(200);
    expect((await withToken("GET", "/api/orders/x/image-plan")).status).toBe(404);
  });

  it("a web session does not work on the ingest route", async () => {
    const response = await h.app.request("/api/ingest", h.json(h.web(staff), "POST", {}));
    expect(response.status).toBe(401);
  });
});

describe("a disabled person is cut off at once", () => {
  it("loses the web session and the extension token the moment a manager disables them", async () => {
    expect((await h.app.request("/api/orders", { headers: h.web(staff) })).status).toBe(200);
    expect((await h.app.request("/api/snapshot-lock", { headers: h.extension(staff) })).status).toBe(200);

    expect((await webJson("PATCH", `/api/users/${staff.user.id}`, { status: "disabled" }, boss)).status).toBe(200);

    expect((await h.app.request("/api/orders", { headers: h.web(staff) })).status).toBe(401);
    expect((await h.app.request("/api/snapshot-lock", { headers: h.extension(staff) })).status).toBe(401);
  });
});

describe("Origin check on writes (CSRF)", () => {
  const patchSettings = (headers: Record<string, string>) => h.app.request("/api/settings", h.json(headers, "PUT", { exchangeRate: 3500 }));

  it("a cookie write from another site, or with no Origin, is refused", async () => {
    expect((await patchSettings({ cookie: boss.cookie, origin: "https://evil.example" })).status).toBe(403);
    expect((await patchSettings({ cookie: boss.cookie })).status).toBe(403);
    expect((await patchSettings({ cookie: boss.cookie, origin: APP_ORIGIN })).status).toBe(200);
  });

  it("reads need no Origin, and the extension's token writes need none", async () => {
    expect((await h.app.request("/api/orders", { headers: { cookie: staff.cookie } })).status).toBe(200);
    const ingest = await h.app.request("/api/ingest", h.json(h.extension(staff), "POST", { type: "order", rawData: loadOrderBody(), pageUrl: "https://trade.1688.com/x", receivedAt: "2026-12-11T10:00:00Z" }));
    expect(ingest.status).toBe(200);
  });

  it("sign-in itself is protected too", async () => {
    expect((await anonymousJson("/api/auth/sign-in", { email: "a@b.com", password: "x" }, { origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("CORS and security headers", () => {
  it("lets only our own page and the extension read answers across origins", async () => {
    const allowed = async (origin: string) => (await h.app.request("/api/health", { headers: { origin } })).headers.get("access-control-allow-origin");
    expect(await allowed(APP_ORIGIN)).toBe(APP_ORIGIN);
    expect(await allowed("chrome-extension://abcdef")).toBe("chrome-extension://abcdef");
    expect(await allowed("https://evil.example")).toBeNull();
    expect((await h.app.request("/api/health", { headers: { origin: "https://evil.example" } })).headers.get("access-control-allow-origin")).not.toBe("*");
  });

  it("sends the security headers on every answer", async () => {
    const response = await h.app.request("/api/health");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=");
  });
});

describe("sign-in, session and sign-out", () => {
  async function invitedWithPassword(email = "new@example.com", password = "a long enough password") {
    const created = inviteLinkResponseSchema.parse(await (await webJson("POST", "/api/users", { email, displayName: "New", role: "staff" }, boss)).json());
    const token = created.inviteUrl.split("#")[1]!;
    const set = await anonymousJson("/api/auth/set-password", { token, password });
    return { created, set, password, token };
  }
  const signIn = (email: string, password: string, headers?: Record<string, string>) => anonymousJson("/api/auth/sign-in", { email, password }, headers);

  it("an invited person sets a password, is signed in, and the link works only once", async () => {
    const { set, token } = await invitedWithPassword();
    expect(set.status).toBe(200);
    expect(sessionResponseSchema.parse(await set.json()).user.email).toBe("new@example.com");
    expect(cookieOf(set)).toContain("cb_session=");
    const again = await anonymousJson("/api/auth/set-password", { token, password: "another long password" });
    expect(again.status).toBe(400);
    expect(await again.json()).toMatchObject({ error: "invite_invalid" });
  });

  it("an expired link is rejected", async () => {
    const created = inviteLinkResponseSchema.parse(await (await webJson("POST", "/api/users", { email: "late@example.com", displayName: "Late", role: "staff" }, boss)).json());
    h.clock.now = new Date(h.clock.now.getTime() + 49 * 3_600_000);
    expect((await anonymousJson("/api/auth/set-password", { token: created.inviteUrl.split("#")[1]!, password: "a long enough password" })).status).toBe(400);
  });

  it("a password shorter than 10 characters is refused", async () => {
    const created = inviteLinkResponseSchema.parse(await (await webJson("POST", "/api/users", { email: "short@example.com", displayName: "S", role: "staff" }, boss)).json());
    expect((await anonymousJson("/api/auth/set-password", { token: created.inviteUrl.split("#")[1]!, password: "short" })).status).toBe(400);
  });

  it("signs in with the right password and sets a safe cookie", async () => {
    const { password } = await invitedWithPassword();
    const response = await signIn("NEW@example.com", password);
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    expect(cookie).toMatch(/cb_session=[A-Za-z0-9_-]{43,}/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");

    const me = await h.app.request("/api/me", { headers: { cookie: cookie.split(";")[0]! } });
    expect(sessionResponseSchema.parse(await me.json()).user.email).toBe("new@example.com");
  });

  it("answers the same for a wrong password and for an unknown email", async () => {
    const { password } = await invitedWithPassword();
    const wrong = await signIn("new@example.com", password + "x");
    const unknown = await signIn("nobody@example.com", password);
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it("signing out ends the session", async () => {
    const { password } = await invitedWithPassword();
    const cookie = cookieOf(await signIn("new@example.com", password)).split(";")[0]!;
    const out = await h.app.request("/api/auth/sign-out", { method: "POST", headers: { cookie, origin: APP_ORIGIN } });
    expect(out.status).toBe(200);
    expect((await h.app.request("/api/me", { headers: { cookie } })).status).toBe(401);
  });

  it("answers 429 after too many wrong passwords and keeps doing so after a restart, then recovers", async () => {
    const { password } = await invitedWithPassword();
    for (let i = 0; i < RATE_LIMIT.perEmail; i++) expect((await signIn("new@example.com", "wrong password " + i)).status).toBe(401);

    const blocked = await signIn("new@example.com", password);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe(String(RATE_LIMIT.windowMs / 1000));

    // The counters live in the database (a restart is covered in auth-service.test.ts), so asking again changes nothing.
    expect((await signIn("new@example.com", password)).status).toBe(429);

    h.clock.now = new Date(h.clock.now.getTime() + RATE_LIMIT.windowMs + 1000);
    expect((await signIn("new@example.com", password)).status).toBe(200);
  });

  it("with TRUST_PROXY the limit counts the last X-Forwarded-For address, which a client cannot choose", async () => {
    const proxied = await buildHarness({ trustProxy: true });
    const attempt = (forwarded: string) =>
      proxied.app.request("/api/auth/sign-in", proxied.json({ origin: APP_ORIGIN, "x-forwarded-for": forwarded }, "POST", { email: `u${Math.random()}@example.com`, password: "wrong password" }));
    for (let i = 0; i < RATE_LIMIT.perIp; i++) await attempt(`1.2.3.${i}, 203.0.113.9`);
    expect((await attempt("9.9.9.9, 203.0.113.9")).status).toBe(429);
    expect((await attempt("9.9.9.9, 203.0.113.10")).status).toBe(401);
  });
});

describe("managing users", () => {
  it("a manager creates a person and gets a one-time link with the token after #", async () => {
    const response = await webJson("POST", "/api/users", { email: "Mai@Example.com", displayName: "Mai", role: "staff" }, boss);
    expect(response.status).toBe(201);
    const created = inviteLinkResponseSchema.parse(await response.json());
    expect(created.user.email).toBe("mai@example.com");
    expect(created.inviteUrl).toMatch(new RegExp(`^${APP_ORIGIN}/invite#`));
    expect(JSON.stringify(created)).not.toMatch(/passwordHash|tokenHash/);
  });

  it("refuses a second account with the same email", async () => {
    const response = await webJson("POST", "/api/users", { email: "STAFF@example.com", displayName: "Dup", role: "staff" }, boss);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "email_taken" });
  });

  it("lists people, resets a link (the old one stops working) and revokes a link", async () => {
    const first = inviteLinkResponseSchema.parse(await (await webJson("POST", "/api/users", { email: "mai@example.com", displayName: "Mai", role: "staff" }, boss)).json());
    const second = inviteLinkResponseSchema.parse(await (await webJson("POST", `/api/users/${first.user.id}/invite`, {}, boss)).json());
    expect((await anonymousJson("/api/auth/set-password", { token: first.inviteUrl.split("#")[1]!, password: "a long enough password" })).status).toBe(400);

    expect((await h.app.request(`/api/users/${first.user.id}/invite`, { method: "DELETE", headers: h.web(boss) })).status).toBe(200);
    expect((await anonymousJson("/api/auth/set-password", { token: second.inviteUrl.split("#")[1]!, password: "a long enough password" })).status).toBe(400);

    const list = userListResponseSchema.parse(await (await h.app.request("/api/users", { headers: h.web(boss) })).json());
    expect(list.users.map((user) => user.email)).toContain("mai@example.com");
  });

  it("a manager cannot disable themselves or the last manager", async () => {
    const self = await webJson("PATCH", `/api/users/${boss.user.id}`, { status: "disabled" }, boss);
    expect(self.status).toBe(403);
    const other = await h.person("boss2@example.com", "manager");
    expect((await webJson("PATCH", `/api/users/${other.user.id}`, { role: "staff" }, boss)).status).toBe(200);
    expect((await webJson("PATCH", `/api/users/${boss.user.id}`, { role: "staff" }, boss)).status).toBe(403);
  });
});

describe("extension token", () => {
  it("shows the full token once, then only a hint; a new token replaces the old; revoking stops it", async () => {
    const created = await webJson("POST", "/api/me/extension-token", {}, staff);
    expect(created.status).toBe(201);
    const { token } = extensionTokenCreatedSchema.parse(await created.json());
    expect((await h.app.request("/api/snapshot-lock", { headers: { authorization: `Bearer ${token}` } })).status).toBe(200);
    expect((await h.app.request("/api/snapshot-lock", { headers: h.extension(staff) })).status).toBe(401);

    const info = await h.app.request("/api/me/extension-token", { headers: h.web(staff) });
    const body = await info.json();
    expect(extensionTokenInfoSchema.safeParse(body).success).toBe(true);
    expect(JSON.stringify(body)).not.toContain(token);

    expect((await h.app.request("/api/me/extension-token", { method: "DELETE", headers: h.web(staff) })).status).toBe(200);
    expect((await h.app.request("/api/snapshot-lock", { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
    expect((await h.app.request("/api/me/extension-token", { headers: h.web(staff) })).status).toBe(404);
  });
});

describe("snapshot lock", () => {
  const lockCall = (method: string, who: Person) => h.app.request("/api/snapshot-lock", { method, headers: h.extension(who) });

  it("one person at a time: the second gets 409 naming the first, the owner can renew and release", async () => {
    const first = await lockCall("POST", staff);
    expect(snapshotLockSchema.parse(await first.json())).toMatchObject({ held: true, isMine: true });

    const second = await lockCall("POST", boss);
    expect(second.status).toBe(409);
    const body = (await second.json()) as { error: string; message: string };
    expect(body.error).toBe("lock_held");
    expect(body.message).toContain("staff");

    expect((await lockCall("POST", staff)).status).toBe(200);
    expect(snapshotLockSchema.parse(await (await lockCall("GET", boss)).json())).toMatchObject({ held: true, isMine: false });
    expect(await (await lockCall("DELETE", staff)).json()).toEqual({ released: true });
    expect((await lockCall("POST", boss)).status).toBe(200);
  });

  it("frees itself after 10 minutes, and only a manager can force it open", async () => {
    await lockCall("POST", staff);
    h.clock.now = new Date(h.clock.now.getTime() + 11 * 60_000);
    expect((await lockCall("POST", boss)).status).toBe(200);
    expect((await h.app.request("/api/snapshot-lock/force", { method: "DELETE", headers: h.extension(staff) })).status).toBe(403);
    expect((await h.app.request("/api/snapshot-lock/force", { method: "DELETE", headers: h.extension(boss) })).status).toBe(200);
    expect(snapshotLockSchema.parse(await (await lockCall("GET", staff)).json())).toEqual({ held: false });
  });
});

describe("the log never holds personal data", () => {
  it("records method, route pattern, status, time and user id only", async () => {
    await h.app.request("/api/auth/sign-in", h.json({ origin: APP_ORIGIN }, "POST", { email: "secret.person@example.com", password: "very secret password" }));
    await h.app.request("/api/orders/1000000000000000003?x=1", { headers: h.web(staff) });
    await h.app.request("/api/ingest", h.json(h.extension(staff), "POST", { type: "order", rawData: loadOrderBody(), pageUrl: "https://trade.1688.com/x", receivedAt: "2026-12-11T10:00:00Z" }));

    const log = h.logs.join("\n");
    expect(h.logs.length).toBeGreaterThanOrEqual(3);
    for (const secret of ["secret.person", "very secret", staff.token, staff.cookie.slice(11), "staff@example.com", "1000000000000000003", "trade.1688.com"]) {
      expect(log).not.toContain(secret);
    }
    expect(log).toContain("GET /api/orders/:id 404");
    expect(log).toContain(`user=${staff.user.id}`);
  });
});

describe("old routes are gone", () => {
  it("has no /api/pairing-token", async () => {
    expect((await h.app.request("/api/pairing-token", { headers: h.web(staff) })).status).toBe(404);
  });
});
