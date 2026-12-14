import type { Role, User } from "@cucbong/core";
import { createApp } from "../../src/app";
import { generateToken, hashToken } from "../../src/auth/tokens";
import { createAccountRepository } from "../../src/db/account-repository";
import { openDatabase } from "../../src/db/database";
import { createRepository } from "../../src/db/repository";
import { createSignInAttemptRepository } from "../../src/db/sign-in-attempt-repository";
import { createSnapshotLockRepository } from "../../src/db/snapshot-lock-repository";
import type { ImageFetcher } from "../../src/images/product-images";

export const APP_ORIGIN = "https://inbound.example.com";

// A signed-in person: a web session (cookie) and an extension token, both ready to use.
export interface Person {
  user: User;
  cookie: string;
  token: string;
}

interface HarnessOptions {
  fetchImage?: ImageFetcher;
  webDir?: string;
  trustProxy?: boolean;
}

// The whole server on an in-memory database, with a clock the test controls and the log captured.
export async function buildHarness(options: HarnessOptions = {}) {
  const db = await openDatabase(":memory:");
  const repo = createRepository(db);
  const accounts = createAccountRepository(db);
  const lock = createSnapshotLockRepository(db);
  const attempts = createSignInAttemptRepository(db);
  const clock = { now: new Date("2026-12-14T08:00:00Z") };
  const logs: string[] = [];
  const app = createApp({
    repo,
    accounts,
    lock,
    attempts,
    config: { appOrigin: APP_ORIGIN, trustProxy: options.trustProxy ?? false },
    fetchImage: options.fetchImage ?? (async () => null),
    ...(options.webDir ? { webDir: options.webDir } : {}),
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
    return { user, cookie: `cb_session=${sessionToken}`, token };
  }

  // Requests the way the web app sends them: cookie plus our own Origin.
  const web = (who: Person, extra: Record<string, string> = {}) => ({ cookie: who.cookie, origin: APP_ORIGIN, ...extra });
  // Requests the way the extension sends them: bearer token only.
  const extension = (who: Person, extra: Record<string, string> = {}) => ({ authorization: `Bearer ${who.token}`, ...extra });

  const json = (headers: Record<string, string>, method: string, body: unknown) => ({
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

  return { app, repo, accounts, lock, attempts, clock, logs, person, web, extension, json };
}

export type Harness = Awaited<ReturnType<typeof buildHarness>>;
