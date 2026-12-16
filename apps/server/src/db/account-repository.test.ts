import { beforeEach, describe, expect, it } from "vitest";
import { createAccountRepository, type AccountRepository } from "./account-repository";
import { openDatabase } from "./database";

const t0 = new Date("2026-12-14T08:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);
const HOUR = 3_600_000;

let accounts: AccountRepository;
beforeEach(async () => {
  accounts = createAccountRepository(await openDatabase(":memory:"));
});

async function newUser(email = "linh@example.com", role: "manager" | "staff" = "staff") {
  const user = await accounts.createUser({ email, displayName: "Linh", role });
  if (!user) throw new Error("user not created");
  return user;
}

describe("users", () => {
  it("creates an active user without a password and lowercases the email", async () => {
    const user = await accounts.createUser({ email: "Linh@Example.com", displayName: "Linh", role: "staff" });
    expect(user).toMatchObject({ email: "linh@example.com", role: "staff", status: "active", lastSignInAt: null });
    expect((await accounts.getCredentials("LINH@example.com"))?.passwordHash).toBeNull();
  });

  it("refuses a second user with the same email", async () => {
    await newUser();
    expect(await accounts.createUser({ email: "LINH@example.com", displayName: "Other", role: "manager" })).toBeUndefined();
    expect(await accounts.listUsers()).toHaveLength(1);
  });

  it("stores the password hash and records the sign-in time", async () => {
    const user = await newUser();
    await accounts.setPasswordHash(user.id, "scrypt$hash");
    await accounts.recordSignIn(user.id, t0);
    expect((await accounts.getCredentials("linh@example.com"))?.passwordHash).toBe("scrypt$hash");
    expect((await accounts.getUser(user.id))?.lastSignInAt).toBe("2026-12-14T08:00:00Z");
  });

  it("never exposes the password hash in a User", async () => {
    const user = await newUser();
    await accounts.setPasswordHash(user.id, "scrypt$hash");
    expect(await accounts.getUser(user.id)).not.toHaveProperty("passwordHash");
    expect((await accounts.listUsers())[0]).not.toHaveProperty("passwordHash");
  });

  it("changes role and status, and returns undefined for an unknown user", async () => {
    const user = await newUser();
    expect((await accounts.updateUser(user.id, { role: "manager" }, t0))?.role).toBe("manager");
    expect(await accounts.updateUser("00000000-0000-4000-8000-000000000000", { role: "staff" }, t0)).toBeUndefined();
  });
});

describe("sessions", () => {
  async function signedIn() {
    const user = await newUser();
    await accounts.createSession({ idHash: "s1", userId: user.id, now: t0, expiresAt: new Date(t0.getTime() + 24 * HOUR) });
    return user;
  }

  it("finds the user of a live session", async () => {
    const user = await signedIn();
    expect((await accounts.getSessionUser("s1", minutes(5), HOUR))?.id).toBe(user.id);
  });

  it("rejects an unknown session, an expired one and an idle one", async () => {
    await signedIn();
    expect(await accounts.getSessionUser("nope", minutes(5), HOUR)).toBeUndefined();
    expect(await accounts.getSessionUser("s1", new Date(t0.getTime() + 25 * HOUR), 48 * HOUR)).toBeUndefined();
    expect(await accounts.getSessionUser("s1", new Date(t0.getTime() + 2 * HOUR), HOUR)).toBeUndefined();
  });

  it("keeps a session alive while it is used within the idle limit", async () => {
    await signedIn();
    expect(await accounts.getSessionUser("s1", minutes(50), HOUR)).toBeDefined();
    expect(await accounts.getSessionUser("s1", minutes(100), HOUR)).toBeDefined();
  });

  it("ends when deleted", async () => {
    const user = await signedIn();
    await accounts.deleteSession("s1");
    expect(await accounts.getSessionUser("s1", minutes(1), HOUR)).toBeUndefined();
    await accounts.createSession({ idHash: "s2", userId: user.id, now: t0, expiresAt: minutes(600) });
    await accounts.deleteUserSessions(user.id);
    expect(await accounts.getSessionUser("s2", minutes(1), HOUR)).toBeUndefined();
  });

  it("stops working at once when the user is disabled", async () => {
    const user = await signedIn();
    await accounts.updateUser(user.id, { status: "disabled" }, minutes(1));
    expect(await accounts.getSessionUser("s1", minutes(2), HOUR)).toBeUndefined();
  });
});

describe("invites", () => {
  const expiresAt = new Date(t0.getTime() + 48 * HOUR);

  it("works once", async () => {
    const user = await newUser();
    await accounts.createInvite({ tokenHash: "i1", userId: user.id, purpose: "invite", expiresAt });
    expect((await accounts.consumeInvite("i1", minutes(1)))?.user.id).toBe(user.id);
    expect(await accounts.consumeInvite("i1", minutes(2))).toBeUndefined();
  });

  it("is rejected after 48 hours and when unknown", async () => {
    const user = await newUser();
    await accounts.createInvite({ tokenHash: "i1", userId: user.id, purpose: "reset", expiresAt });
    expect(await accounts.consumeInvite("i1", new Date(expiresAt.getTime() + 1))).toBeUndefined();
    expect(await accounts.consumeInvite("unknown", t0)).toBeUndefined();
  });

  it("is cancelled by a newer link for the same user", async () => {
    const user = await newUser();
    await accounts.createInvite({ tokenHash: "old", userId: user.id, purpose: "invite", expiresAt });
    await accounts.createInvite({ tokenHash: "new", userId: user.id, purpose: "reset", expiresAt });
    expect(await accounts.consumeInvite("old", minutes(1))).toBeUndefined();
    expect((await accounts.consumeInvite("new", minutes(1)))?.purpose).toBe("reset");
  });

  it("can be revoked by the manager", async () => {
    const user = await newUser();
    await accounts.createInvite({ tokenHash: "i1", userId: user.id, purpose: "invite", expiresAt });
    await accounts.revokeInvite(user.id);
    expect(await accounts.consumeInvite("i1", minutes(1))).toBeUndefined();
  });
});

describe("extension tokens", () => {
  it("identifies the user and records the last use", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "t1", userId: user.id, hint: "…abcd", now: t0 });
    expect((await accounts.findUserByExtensionToken("t1", minutes(3)))?.id).toBe(user.id);
    expect(await accounts.getExtensionTokenInfo(user.id)).toEqual({ hint: "…abcd", createdAt: "2026-12-14T08:00:00Z", lastUsedAt: "2026-12-14T08:03:00Z" });
  });

  it("info never contains the token or its hash", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "t1", userId: user.id, hint: "…abcd", now: t0 });
    expect(Object.keys((await accounts.getExtensionTokenInfo(user.id))!).sort()).toEqual(["createdAt", "hint", "lastUsedAt"]);
  });

  it("a new token replaces the old one", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "t1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.saveExtensionToken({ tokenHash: "t2", userId: user.id, hint: "…2222", now: minutes(1) });
    expect(await accounts.findUserByExtensionToken("t1", minutes(2))).toBeUndefined();
    expect(await accounts.findUserByExtensionToken("t2", minutes(2))).toBeDefined();
  });

  it("stops working when revoked", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "t1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.revokeExtensionToken(user.id, minutes(1));
    expect(await accounts.findUserByExtensionToken("t1", minutes(2))).toBeUndefined();
    expect(await accounts.getExtensionTokenInfo(user.id)).toBeUndefined();
  });

  it("stops working at once when the user is disabled, and stays dead after re-enabling", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "t1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.updateUser(user.id, { status: "disabled" }, minutes(1));
    expect(await accounts.findUserByExtensionToken("t1", minutes(2))).toBeUndefined();
    await accounts.updateUser(user.id, { status: "active" }, minutes(3));
    expect(await accounts.findUserByExtensionToken("t1", minutes(4))).toBeUndefined();
  });
});

describe("MCP tokens", () => {
  it("finds the user by token and records when it was used", async () => {
    const user = await newUser();
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…abcd", now: t0 });
    expect((await accounts.findUserByMcpToken("m1", minutes(3)))?.id).toBe(user.id);
    expect(await accounts.getMcpTokenInfo(user.id)).toEqual({ hint: "…abcd", createdAt: "2026-12-14T08:00:00Z", lastUsedAt: "2026-12-14T08:03:00Z" });
  });

  it("never exposes the token hash in the info", async () => {
    const user = await newUser();
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…abcd", now: t0 });
    expect(Object.keys((await accounts.getMcpTokenInfo(user.id))!).sort()).toEqual(["createdAt", "hint", "lastUsedAt"]);
  });

  it("keeps one active token per user: a new one replaces the old", async () => {
    const user = await newUser();
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.saveMcpToken({ tokenHash: "m2", userId: user.id, hint: "…2222", now: minutes(1) });
    expect(await accounts.findUserByMcpToken("m1", minutes(2))).toBeUndefined();
    expect(await accounts.findUserByMcpToken("m2", minutes(2))).toBeDefined();
  });

  it("a revoked token finds no user", async () => {
    const user = await newUser();
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.revokeMcpToken(user.id, minutes(1));
    expect(await accounts.findUserByMcpToken("m1", minutes(2))).toBeUndefined();
    expect(await accounts.getMcpTokenInfo(user.id)).toBeUndefined();
  });

  it("disabling the user revokes the MCP token", async () => {
    const user = await newUser();
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…1111", now: t0 });
    await accounts.updateUser(user.id, { status: "disabled" }, minutes(1));
    expect(await accounts.findUserByMcpToken("m1", minutes(2))).toBeUndefined();
    await accounts.updateUser(user.id, { status: "active" }, minutes(3));
    expect(await accounts.findUserByMcpToken("m1", minutes(4))).toBeUndefined();
  });

  it("an extension token is not accepted as an MCP token and the other way round", async () => {
    const user = await newUser();
    await accounts.saveExtensionToken({ tokenHash: "e1", userId: user.id, hint: "…e", now: t0 });
    await accounts.saveMcpToken({ tokenHash: "m1", userId: user.id, hint: "…m", now: t0 });
    expect(await accounts.findUserByMcpToken("e1", minutes(1))).toBeUndefined();
    expect(await accounts.findUserByExtensionToken("m1", minutes(1))).toBeUndefined();
  });
});
