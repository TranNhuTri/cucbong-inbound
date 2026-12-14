import type { CreateUserRequest, InviteLinkResponse, UpdateUserRequest, User } from "@cucbong/core";
import { generateToken, hashToken } from "../auth/tokens";
import type { AccountRepository } from "../db/account-repository";

export const INVITE_TTL_MS = 48 * 3_600_000;

// The token sits after the # so it is never sent to the server or written in a log; the web app reads it from there.
export async function issueInviteLink(
  accounts: AccountRepository,
  userId: string,
  purpose: "invite" | "reset",
  appOrigin: string,
  now: Date,
): Promise<{ inviteUrl: string; expiresAt: string }> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  await accounts.createInvite({ tokenHash: hashToken(token), userId, purpose, expiresAt });
  return { inviteUrl: `${appOrigin}/invite#${token}`, expiresAt: expiresAt.toISOString() };
}

export type CreateUserResult = { status: "ok"; result: InviteLinkResponse } | { status: "email_taken" };

export async function createUserWithInvite(accounts: AccountRepository, request: CreateUserRequest, appOrigin: string, now: Date): Promise<CreateUserResult> {
  const user = await accounts.createUser(request);
  if (!user) return { status: "email_taken" };
  return { status: "ok", result: { user, ...(await issueInviteLink(accounts, user.id, "invite", appOrigin, now)) } };
}

export type UpdateUserResult = { status: "ok"; user: User } | { status: "not_found" } | { status: "forbidden" };

// Rules: nobody disables or demotes themselves, and at least one active manager always remains.
export async function updateUserAsManager(accounts: AccountRepository, actorId: string, targetId: string, update: UpdateUserRequest, now: Date): Promise<UpdateUserResult> {
  const users = await accounts.listUsers();
  const target = users.find((user) => user.id === targetId);
  if (!target) return { status: "not_found" };

  const losesManager = target.role === "manager" && target.status === "active" && (update.role === "staff" || update.status === "disabled");
  if (losesManager && targetId === actorId) return { status: "forbidden" };
  if (losesManager && !users.some((user) => user.id !== targetId && user.role === "manager" && user.status === "active")) return { status: "forbidden" };
  if (targetId === actorId && update.status === "disabled") return { status: "forbidden" };

  const user = await accounts.updateUser(targetId, update, now);
  return user ? { status: "ok", user } : { status: "not_found" };
}

// For the very first account (nobody can sign in to create it) and for a manager who lost their link.
// Run from the command line by someone with access to the database; see scripts/create-manager.ts.
export async function ensureManager(accounts: AccountRepository, request: { email: string; displayName: string }, appOrigin: string, now: Date): Promise<InviteLinkResponse> {
  const created = await createUserWithInvite(accounts, { ...request, role: "manager" }, appOrigin, now);
  if (created.status === "ok") return created.result;
  const existing = (await accounts.listUsers()).find((user) => user.email === request.email.trim().toLowerCase());
  if (!existing) throw new Error("Could not create the manager");
  return { user: existing, ...(await issueInviteLink(accounts, existing.id, "reset", appOrigin, now)) };
}
