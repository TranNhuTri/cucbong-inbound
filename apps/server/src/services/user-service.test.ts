import { beforeEach, describe, expect, it } from "vitest";
import { createAccountRepository, type AccountRepository } from "../db/account-repository";
import { openDatabase } from "../db/database";
import { createUserWithInvite, ensureManager, INVITE_TTL_MS, issueInviteLink, updateUserAsManager } from "./user-service";

const t0 = new Date("2026-12-14T08:00:00Z");
const ORIGIN = "https://inbound.example.com";

let accounts: AccountRepository;
beforeEach(async () => {
  accounts = createAccountRepository(await openDatabase(":memory:"));
});

async function create(email: string, role: "manager" | "staff" = "staff") {
  const created = await createUserWithInvite(accounts, { email, displayName: email.split("@")[0]!, role }, ORIGIN, t0);
  if (created.status !== "ok") throw new Error("not created");
  return created.result;
}

describe("createUserWithInvite", () => {
  it("returns the user and a link valid for 48 hours, with the token after # so servers never see it", async () => {
    const { user, inviteUrl, expiresAt } = await create("linh@example.com");
    expect(user.status).toBe("active");
    expect(inviteUrl).toMatch(/^https:\/\/inbound\.example\.com\/invite#[A-Za-z0-9_-]{43,}$/);
    expect(new Date(expiresAt).getTime() - t0.getTime()).toBe(INVITE_TTL_MS);
  });

  it("refuses an email that is already used", async () => {
    await create("linh@example.com");
    expect((await createUserWithInvite(accounts, { email: "LINH@example.com", displayName: "X", role: "staff" }, ORIGIN, t0)).status).toBe("email_taken");
  });
});

describe("issueInviteLink", () => {
  it("a new link cancels the previous one", async () => {
    const first = await create("linh@example.com");
    const second = await issueInviteLink(accounts, first.user.id, "reset", ORIGIN, t0);
    expect(second.inviteUrl).not.toBe(first.inviteUrl);
    expect(await accounts.consumeInvite((await import("../auth/tokens")).hashToken(first.inviteUrl.split("#")[1]!), t0)).toBeUndefined();
  });
});

describe("updateUserAsManager", () => {
  it("changes another person's role and status", async () => {
    const manager = await create("boss@example.com", "manager");
    const staff = await create("linh@example.com");
    const result = await updateUserAsManager(accounts, manager.user.id, staff.user.id, { role: "manager" }, t0);
    expect(result).toMatchObject({ status: "ok", user: { role: "manager" } });
  });

  it("does not let a manager disable or demote themselves", async () => {
    const manager = await create("boss@example.com", "manager");
    await create("other@example.com", "manager");
    expect(await updateUserAsManager(accounts, manager.user.id, manager.user.id, { status: "disabled" }, t0)).toEqual({ status: "forbidden" });
    expect(await updateUserAsManager(accounts, manager.user.id, manager.user.id, { role: "staff" }, t0)).toEqual({ status: "forbidden" });
  });

  it("always leaves at least one active manager", async () => {
    const boss = await create("boss@example.com", "manager");
    const second = await create("second@example.com", "manager");
    expect((await updateUserAsManager(accounts, boss.user.id, second.user.id, { status: "disabled" }, t0)).status).toBe("ok");
    const third = await create("third@example.com", "manager");
    await updateUserAsManager(accounts, third.user.id, boss.user.id, { status: "disabled" }, t0);
    // Only `third` is left active: nobody may take their manager role away.
    expect(await updateUserAsManager(accounts, boss.user.id, third.user.id, { role: "staff" }, t0)).toEqual({ status: "forbidden" });
  });

  it("reports an unknown person", async () => {
    const manager = await create("boss@example.com", "manager");
    expect(await updateUserAsManager(accounts, manager.user.id, "00000000-0000-4000-8000-000000000000", { role: "staff" }, t0)).toEqual({ status: "not_found" });
  });
});

describe("ensureManager", () => {
  it("creates the first manager with a link", async () => {
    const result = await ensureManager(accounts, { email: "Boss@Example.com", displayName: "Boss" }, ORIGIN, t0);
    expect(result.user).toMatchObject({ email: "boss@example.com", role: "manager", status: "active" });
    expect(result.inviteUrl).toContain("/invite#");
  });

  it("for an email that exists, gives a fresh link and does not change the account", async () => {
    const first = await ensureManager(accounts, { email: "boss@example.com", displayName: "Boss" }, ORIGIN, t0);
    const again = await ensureManager(accounts, { email: "boss@example.com", displayName: "Other name" }, ORIGIN, t0);
    expect(again.user).toEqual(first.user);
    expect(again.inviteUrl).not.toBe(first.inviteUrl);
    expect(await accounts.listUsers()).toHaveLength(1);
  });
});
