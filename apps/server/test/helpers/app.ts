import type { Role, User } from "@cucbong/core";
import { createApp } from "../../src/app";
import { generateToken, hashToken } from "../../src/auth/tokens";
import { createAccountRepository } from "../../src/db/account-repository";
import { openDatabase } from "../../src/db/database";
import { createRepository } from "../../src/db/repository";
import { createSeoRepository } from "../../src/db/seo-repository";
import { createSignInAttemptRepository } from "../../src/db/sign-in-attempt-repository";
import { createSnapshotLockRepository } from "../../src/db/snapshot-lock-repository";

export const APP_ORIGIN = "https://inbound.example.com";
export const APP_HOST = "inbound.example.com";

// A signed-in person: a web session (cookie) and an extension token, both ready to use.
export interface Person {
  user: User;
  cookie: string;
  token: string;
  // The person's token for the AI client (MCP).
  mcpToken: string;
}

interface HarnessOptions {
  webDir?: string;
  trustProxy?: boolean;
  mcpRateLimit?: { max: number; windowMs: number };
}

// The whole server on an in-memory database, with a clock the test controls and the log captured.
export async function buildHarness(options: HarnessOptions = {}) {
  const db = await openDatabase(":memory:");
  const repo = createRepository(db);
  const seo = createSeoRepository(db);
  const accounts = createAccountRepository(db);
  const lock = createSnapshotLockRepository(db);
  const attempts = createSignInAttemptRepository(db);
  const clock = { now: new Date("2026-12-14T08:00:00Z") };
  const logs: string[] = [];
  const app = createApp({
    repo,
    seo,
    accounts,
    lock,
    attempts,
    config: { appOrigin: APP_ORIGIN, trustProxy: options.trustProxy ?? false },
    ...(options.webDir ? { webDir: options.webDir } : {}),
    ...(options.mcpRateLimit ? { mcpRateLimit: options.mcpRateLimit } : {}),
    now: () => clock.now,
    log: (line) => logs.push(line),
  });

  async function person(email: string, role: Role = "staff"): Promise<Person> {
    const user = await accounts.createUser({ email, displayName: email.split("@")[0]!, role });
    if (!user) throw new Error(`could not create ${email}`);
    const sessionToken = generateToken();
    await accounts.createSession({ idHash: hashToken(sessionToken), userId: user.id, now: clock.now, expiresAt: new Date(clock.now.getTime() + 30 * 24 * 3_600_000) });
    const token = generateToken();
    await accounts.saveExtensionToken({ tokenHash: hashToken(token), userId: user.id, hint: "…test", now: clock.now });
    const mcpToken = generateToken();
    await accounts.saveMcpToken({ tokenHash: hashToken(mcpToken), userId: user.id, hint: "…mcp1", now: clock.now });
    return { user, cookie: `cb_session=${sessionToken}`, token, mcpToken };
  }

  // Requests the way the web app sends them: cookie plus our own Origin.
  const web = (who: Person, extra: Record<string, string> = {}) => ({ cookie: who.cookie, origin: APP_ORIGIN, ...extra });
  // Requests the way the extension sends them: bearer token only.
  const extension = (who: Person, extra: Record<string, string> = {}) => ({ authorization: `Bearer ${who.token}`, ...extra });

  // Requests the way an AI client sends them: bearer MCP token and our own Host.
  const mcp = (who: Person, extra: Record<string, string> = {}) => ({ authorization: `Bearer ${who.mcpToken}`, host: APP_HOST, "content-type": "application/json", accept: "application/json, text/event-stream", ...extra });

  const json = (headers: Record<string, string>, method: string, body: unknown) => ({
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

  return { app, repo, seo, accounts, lock, attempts, clock, logs, person, web, extension, mcp, json };
}

export type Harness = Awaited<ReturnType<typeof buildHarness>>;
