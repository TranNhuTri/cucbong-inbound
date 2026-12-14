import { beforeEach, describe, expect, it } from "vitest";
import { hashToken } from "../auth/tokens";
import { createAccountRepository, type AccountRepository } from "../db/account-repository";
import { openDatabase, type Database } from "../db/database";
import { createSignInAttemptRepository } from "../db/sign-in-attempt-repository";
import { RATE_LIMIT, SESSION_IDLE_MS, setPasswordFromInvite, signIn, type AuthDeps } from "./auth-service";
import { createUserWithInvite } from "./user-service";

const t0 = new Date("2026-12-14T08:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);
const ORIGIN = "https://inbound.example.com";
const PASSWORD = "a long enough password";

let db: Database;
let deps: AuthDeps;
let accounts: AccountRepository;
beforeEach(async () => {
  db = await openDatabase(":memory:");
  accounts = createAccountRepository(db);
  deps = { accounts, attempts: createSignInAttemptRepository(db) };
});

// A person with a password, set through the invite link like in real life.
async function personWithPassword(email = "linh@example.com") {
  const created = await createUserWithInvite(accounts, { email, displayName: "Linh", role: "staff" }, ORIGIN, t0);
  if (created.status !== "ok") throw new Error("not created");
  const token = created.result.inviteUrl.split("#")[1]!;
  await setPasswordFromInvite(deps, { token, password: PASSWORD }, t0);
  return created.result.user;
}

describe("setPasswordFromInvite", () => {
  it("sets the password, signs the person in, and the link cannot be used twice", async () => {
    const created = await createUserWithInvite(accounts, { email: "linh@example.com", displayName: "Linh", role: "staff" }, ORIGIN, t0);
    if (created.status !== "ok") throw new Error("not created");
    const token = created.result.inviteUrl.split("#")[1]!;

    const first = await setPasswordFromInvite(deps, { token, password: PASSWORD }, minutes(1));
    expect(first.status).toBe("ok");
    if (first.status === "ok") {
      expect((await accounts.getSessionUser(hashToken(first.sessionToken), minutes(2), SESSION_IDLE_MS))?.email).toBe("linh@example.com");
    }
    expect((await setPasswordFromInvite(deps, { token, password: "another long password" }, minutes(2))).status).toBe("invalid");
  });

  it("rejects an expired link, an unknown one, and a link of a disabled person", async () => {
    const created = await createUserWithInvite(accounts, { email: "linh@example.com", displayName: "Linh", role: "staff" }, ORIGIN, t0);
    if (created.status !== "ok") throw new Error("not created");
    const token = created.result.inviteUrl.split("#")[1]!;

    expect((await setPasswordFromInvite(deps, { token, password: PASSWORD }, minutes(49 * 60))).status).toBe("invalid");
    expect((await setPasswordFromInvite(deps, { token: "unknown", password: PASSWORD }, t0)).status).toBe("invalid");
  });

  it("rejects the link of a person who was disabled after the invite", async () => {
    const created = await createUserWithInvite(accounts, { email: "linh@example.com", displayName: "Linh", role: "staff" }, ORIGIN, t0);
    if (created.status !== "ok") throw new Error("not created");
    await accounts.updateUser(created.result.user.id, { status: "disabled" }, t0);
    const token = created.result.inviteUrl.split("#")[1]!;
    expect((await setPasswordFromInvite(deps, { token, password: PASSWORD }, minutes(1))).status).toBe("invalid");
  });
});

describe("signIn", () => {
  it("signs in with the right password and creates a session", async () => {
    await personWithPassword();
    const result = await signIn(deps, { email: "LINH@example.com", password: PASSWORD, ip: "1.1.1.1" }, minutes(5));
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect((await accounts.getUser(result.user.id))?.lastSignInAt).toBe("2026-12-14T08:05:00Z");
      expect((await accounts.getSessionUser(hashToken(result.sessionToken), minutes(6), SESSION_IDLE_MS))?.email).toBe("linh@example.com");
    }
  });

  it("gives the same answer for a wrong password, an unknown email, a person with no password yet, and a disabled person", async () => {
    const person = await personWithPassword();
    await createUserWithInvite(accounts, { email: "new@example.com", displayName: "New", role: "staff" }, ORIGIN, t0);
    const attempt = (email: string, password: string) => signIn(deps, { email, password, ip: "2.2.2.2" }, minutes(1));

    const answers = [
      await attempt("linh@example.com", "wrong password here"),
      await attempt("nobody@example.com", PASSWORD),
      await attempt("new@example.com", PASSWORD),
    ];
    await accounts.updateUser(person.id, { status: "disabled" }, minutes(1));
    answers.push(await attempt("linh@example.com", PASSWORD));

    for (const answer of answers) expect(answer).toEqual({ status: "invalid" });
  });

  it("locks an email after too many wrong passwords, even for the right password, and unlocks after the window", async () => {
    await personWithPassword();
    for (let i = 0; i < RATE_LIMIT.perEmail; i++) {
      expect((await signIn(deps, { email: "linh@example.com", password: "wrong password " + i, ip: `9.9.9.${i}` }, minutes(i))).status).toBe("invalid");
    }
    expect(await signIn(deps, { email: "linh@example.com", password: PASSWORD, ip: "8.8.8.8" }, minutes(6))).toMatchObject({ status: "rate_limited" });
    const later = await signIn(deps, { email: "linh@example.com", password: PASSWORD, ip: "8.8.8.8" }, minutes(RATE_LIMIT.windowMs / 60_000 + 6));
    expect(later.status).toBe("ok");
  });

  it("limits one IP across many emails", async () => {
    for (let i = 0; i < RATE_LIMIT.perIp; i++) await signIn(deps, { email: `user${i}@example.com`, password: "wrong password", ip: "7.7.7.7" }, minutes(1));
    expect(await signIn(deps, { email: "another@example.com", password: "wrong password", ip: "7.7.7.7" }, minutes(2))).toMatchObject({ status: "rate_limited" });
    expect((await signIn(deps, { email: "another@example.com", password: "wrong password", ip: "6.6.6.6" }, minutes(2))).status).toBe("invalid");
  });

  it("keeps counting after the server restarts, because the counters are in the database", async () => {
    await personWithPassword();
    for (let i = 0; i < RATE_LIMIT.perEmail; i++) await signIn(deps, { email: "linh@example.com", password: "wrong password " + i, ip: "5.5.5.5" }, minutes(1));
    // A restarted server builds new repositories on the same database.
    const restarted: AuthDeps = { accounts: createAccountRepository(db), attempts: createSignInAttemptRepository(db) };
    expect(await signIn(restarted, { email: "linh@example.com", password: PASSWORD, ip: "5.5.5.5" }, minutes(2))).toMatchObject({ status: "rate_limited" });
  });

  it("a successful sign-in clears the failures of that email", async () => {
    await personWithPassword();
    for (let i = 0; i < RATE_LIMIT.perEmail - 1; i++) await signIn(deps, { email: "linh@example.com", password: "wrong password " + i, ip: "4.4.4.4" }, minutes(1));
    expect((await signIn(deps, { email: "linh@example.com", password: PASSWORD, ip: "4.4.4.4" }, minutes(2))).status).toBe("ok");
    for (let i = 0; i < RATE_LIMIT.perEmail - 1; i++) {
      expect((await signIn(deps, { email: "linh@example.com", password: "wrong password " + i, ip: "4.4.4.5" }, minutes(3))).status).toBe("invalid");
    }
  });
});
