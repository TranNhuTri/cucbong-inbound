import type { SetPasswordRequest, User } from "@cucbong/core";
import { hashPassword, verifyPassword } from "../auth/password";
import { generateToken, hashToken } from "../auth/tokens";
import type { AccountRepository } from "../db/account-repository";
import type { SignInAttemptRepository } from "../db/sign-in-attempt-repository";

// A session ends after a week without use, and always after 30 days.
export const SESSION_IDLE_MS = 7 * 24 * 3_600_000;
export const SESSION_ABSOLUTE_MS = 30 * 24 * 3_600_000;
// Wrong passwords inside the window: per email and per IP address (D16).
export const RATE_LIMIT = { windowMs: 15 * 60_000, perEmail: 5, perIp: 20 };

export interface AuthDeps {
  accounts: AccountRepository;
  attempts: SignInAttemptRepository;
}

export type SignInResult =
  | { status: "ok"; user: User; sessionToken: string }
  // One answer for every reason (unknown email, wrong password, no password yet, disabled), so nobody can probe which emails exist.
  | { status: "invalid" }
  | { status: "rate_limited"; retryAfterSeconds: number };

// Checked when the email is unknown, so the answer takes as long as for a real person.
let decoyHash: Promise<string> | undefined;

// The counters store hashes, not the email or the IP address.
const emailKey = (email: string) => hashToken(`email:${email}`);
const ipKey = (ip: string) => hashToken(`ip:${ip}`);

async function startSession(accounts: AccountRepository, userId: string, now: Date): Promise<string> {
  const sessionToken = generateToken();
  await accounts.createSession({ idHash: hashToken(sessionToken), userId, now, expiresAt: new Date(now.getTime() + SESSION_ABSOLUTE_MS) });
  await accounts.recordSignIn(userId, now);
  return sessionToken;
}

export async function signIn(deps: AuthDeps, input: { email: string; password: string; ip: string }, now: Date): Promise<SignInResult> {
  const { accounts, attempts } = deps;
  const email = emailKey(input.email);
  const ip = ipKey(input.ip);
  const since = new Date(now.getTime() - RATE_LIMIT.windowMs);
  const [emailFailures, ipFailures] = await Promise.all([attempts.countFailuresSince(email, since), attempts.countFailuresSince(ip, since)]);
  if (emailFailures >= RATE_LIMIT.perEmail || ipFailures >= RATE_LIMIT.perIp) {
    return { status: "rate_limited", retryAfterSeconds: RATE_LIMIT.windowMs / 1000 };
  }

  const credentials = await accounts.getCredentials(input.email);
  decoyHash ??= hashPassword("decoy password for timing");
  const passwordMatches = await verifyPassword(input.password, credentials?.passwordHash ?? (await decoyHash));
  if (!credentials || !credentials.passwordHash || !passwordMatches || credentials.user.status !== "active") {
    await Promise.all([attempts.recordFailure(email, now), attempts.recordFailure(ip, now)]);
    await attempts.deleteOlderThan(since);
    return { status: "invalid" };
  }

  await attempts.clear(email);
  return { status: "ok", user: credentials.user, sessionToken: await startSession(accounts, credentials.user.id, now) };
}

export type SetPasswordResult = { status: "ok"; user: User; sessionToken: string } | { status: "invalid" };

// The person arrives with an invite or reset link, picks a password and is signed in.
export async function setPasswordFromInvite(deps: AuthDeps, request: SetPasswordRequest, now: Date): Promise<SetPasswordResult> {
  const { accounts } = deps;
  const consumed = await accounts.consumeInvite(hashToken(request.token), now);
  if (!consumed || consumed.user.status !== "active") return { status: "invalid" };
  await accounts.setPasswordHash(consumed.user.id, await hashPassword(request.password));
  return { status: "ok", user: consumed.user, sessionToken: await startSession(accounts, consumed.user.id, now) };
}
