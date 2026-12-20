import type { CreateUserRequest, ExtensionTokenInfo, McpTokenInfo, UpdateUserRequest, User } from "@cucbong/core";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "./database";
import { extensionTokens, invites, mcpTokens, sessions, users } from "./schema";

type UserRow = typeof users.$inferSelect;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
    lastSignInAt: row.lastSignInAt,
  };
}

// Users, sessions, invite links, extension tokens and MCP tokens.
// Tokens and session ids arrive already hashed (SHA-256); this layer never sees a raw secret.
export function createAccountRepository(db: Database) {
  async function getUser(id: string): Promise<User | undefined> {
    const row = await db.query.users.findFirst({ where: eq(users.id, id) });
    return row ? toUser(row) : undefined;
  }

  return {
    // Returns undefined when the email is already used.
    async createUser(input: CreateUserRequest): Promise<User | undefined> {
      const [row] = await db
        .insert(users)
        .values({ email: input.email.trim().toLowerCase(), displayName: input.displayName, role: input.role })
        .onConflictDoNothing({ target: users.email })
        .returning();
      return row ? toUser(row) : undefined;
    },

    getUser,

    async listUsers(): Promise<User[]> {
      return (await db.select().from(users).orderBy(asc(users.createdAt))).map(toUser);
    },

    // The manager's list: with whether each person has an active MCP token, so it can be seen and revoked.
    async listUsersWithMcpToken(): Promise<(User & { hasMcpToken: boolean })[]> {
      const rows = await db
        .select({ user: users, mcpTokenHash: mcpTokens.tokenHash, mcpRevokedAt: mcpTokens.revokedAt })
        .from(users)
        .leftJoin(mcpTokens, eq(mcpTokens.userId, users.id))
        .orderBy(asc(users.createdAt));
      return rows.map((row) => ({ ...toUser(row.user), hasMcpToken: row.mcpTokenHash !== null && row.mcpRevokedAt === null }));
    },

    // For sign-in: the password hash is null until the person sets one from the invite link.
    async getCredentials(email: string): Promise<{ user: User; passwordHash: string | null } | undefined> {
      const row = await db.query.users.findFirst({ where: eq(users.email, email.trim().toLowerCase()) });
      return row ? { user: toUser(row), passwordHash: row.passwordHash } : undefined;
    },

    // Disabling a user ends their sessions and revokes their extension and MCP tokens at once.
    async updateUser(id: string, update: UpdateUserRequest, now: Date): Promise<User | undefined> {
      const [row] = await db.update(users).set(update).where(eq(users.id, id)).returning();
      if (!row) return undefined;
      if (update.status === "disabled") {
        await db.delete(sessions).where(eq(sessions.userId, id));
        await db
          .update(extensionTokens)
          .set({ revokedAt: now.toISOString() })
          .where(and(eq(extensionTokens.userId, id), isNull(extensionTokens.revokedAt)));
        await db
          .update(mcpTokens)
          .set({ revokedAt: now.toISOString() })
          .where(and(eq(mcpTokens.userId, id), isNull(mcpTokens.revokedAt)));
      }
      return toUser(row);
    },

    async setPasswordHash(userId: string, passwordHash: string): Promise<void> {
      await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
    },

    async recordSignIn(userId: string, now: Date): Promise<void> {
      await db.update(users).set({ lastSignInAt: now.toISOString() }).where(eq(users.id, userId));
    },

    async createSession(input: { idHash: string; userId: string; now: Date; expiresAt: Date }): Promise<void> {
      await db.insert(sessions).values({
        idHash: input.idHash,
        userId: input.userId,
        createdAt: input.now.toISOString(),
        lastSeenAt: input.now.toISOString(),
        expiresAt: input.expiresAt.toISOString(),
      });
    },

    // A session works until its absolute expiry and while it was used within `idleMs`; a disabled user has none.
    async getSessionUser(idHash: string, now: Date, idleMs: number): Promise<User | undefined> {
      const idleSince = new Date(now.getTime() - idleMs).toISOString();
      const [found] = await db
        .select({ user: users })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.idHash, idHash), gt(sessions.expiresAt, now.toISOString()), gt(sessions.lastSeenAt, idleSince), eq(users.status, "active")));
      if (!found) return undefined;
      await db.update(sessions).set({ lastSeenAt: now.toISOString() }).where(eq(sessions.idHash, idHash));
      return toUser(found.user);
    },

    async deleteSession(idHash: string): Promise<void> {
      await db.delete(sessions).where(eq(sessions.idHash, idHash));
    },

    async deleteUserSessions(userId: string): Promise<void> {
      await db.delete(sessions).where(eq(sessions.userId, userId));
    },

    // A new link cancels the previous unused one for the same user.
    async createInvite(input: { tokenHash: string; userId: string; purpose: "invite" | "reset"; expiresAt: Date }): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.delete(invites).where(and(eq(invites.userId, input.userId), isNull(invites.usedAt)));
        await tx.insert(invites).values({ tokenHash: input.tokenHash, userId: input.userId, purpose: input.purpose, expiresAt: input.expiresAt.toISOString() });
      });
    },

    // The link works once: the UPDATE only matches an unused, unexpired invite.
    async consumeInvite(tokenHash: string, now: Date): Promise<{ user: User; purpose: "invite" | "reset" } | undefined> {
      const [used] = await db
        .update(invites)
        .set({ usedAt: now.toISOString() })
        .where(and(eq(invites.tokenHash, tokenHash), isNull(invites.usedAt), gt(invites.expiresAt, now.toISOString())))
        .returning({ userId: invites.userId, purpose: invites.purpose });
      if (!used) return undefined;
      const user = await getUser(used.userId);
      return user ? { user, purpose: used.purpose } : undefined;
    },

    async revokeInvite(userId: string): Promise<void> {
      await db.delete(invites).where(and(eq(invites.userId, userId), isNull(invites.usedAt)));
    },

    // One token per user: a new one replaces the old.
    async saveExtensionToken(input: { tokenHash: string; userId: string; hint: string; now: Date }): Promise<void> {
      const row = { tokenHash: input.tokenHash, hint: input.hint, createdAt: input.now.toISOString(), lastUsedAt: null, revokedAt: null };
      await db
        .insert(extensionTokens)
        .values({ userId: input.userId, ...row })
        .onConflictDoUpdate({ target: extensionTokens.userId, set: row });
    },

    async getExtensionTokenInfo(userId: string): Promise<ExtensionTokenInfo | undefined> {
      const row = await db.query.extensionTokens.findFirst({ where: and(eq(extensionTokens.userId, userId), isNull(extensionTokens.revokedAt)) });
      return row ? { hint: row.hint, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt } : undefined;
    },

    // Used on every ingest request; a revoked token or a disabled user finds nothing.
    async findUserByExtensionToken(tokenHash: string, now: Date): Promise<User | undefined> {
      const [found] = await db
        .select({ user: users })
        .from(extensionTokens)
        .innerJoin(users, eq(users.id, extensionTokens.userId))
        .where(and(eq(extensionTokens.tokenHash, tokenHash), isNull(extensionTokens.revokedAt), eq(users.status, "active")));
      if (!found) return undefined;
      await db.update(extensionTokens).set({ lastUsedAt: now.toISOString() }).where(eq(extensionTokens.tokenHash, tokenHash));
      return toUser(found.user);
    },

    async revokeExtensionToken(userId: string, now: Date): Promise<void> {
      await db
        .update(extensionTokens)
        .set({ revokedAt: now.toISOString() })
        .where(and(eq(extensionTokens.userId, userId), isNull(extensionTokens.revokedAt)));
    },

    // One MCP token per user: a new one replaces the old.
    async saveMcpToken(input: { tokenHash: string; userId: string; hint: string; now: Date }): Promise<void> {
      const row = { tokenHash: input.tokenHash, hint: input.hint, createdAt: input.now.toISOString(), lastUsedAt: null, revokedAt: null };
      await db
        .insert(mcpTokens)
        .values({ userId: input.userId, ...row })
        .onConflictDoUpdate({ target: mcpTokens.userId, set: row });
    },

    async getMcpTokenInfo(userId: string): Promise<McpTokenInfo | undefined> {
      const row = await db.query.mcpTokens.findFirst({ where: and(eq(mcpTokens.userId, userId), isNull(mcpTokens.revokedAt)) });
      return row ? { hint: row.hint, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt } : undefined;
    },

    // Used on every MCP request; a revoked token or a disabled user finds nothing.
    async findUserByMcpToken(tokenHash: string, now: Date): Promise<User | undefined> {
      const [found] = await db
        .select({ user: users })
        .from(mcpTokens)
        .innerJoin(users, eq(users.id, mcpTokens.userId))
        .where(and(eq(mcpTokens.tokenHash, tokenHash), isNull(mcpTokens.revokedAt), eq(users.status, "active")));
      if (!found) return undefined;
      await db.update(mcpTokens).set({ lastUsedAt: now.toISOString() }).where(eq(mcpTokens.tokenHash, tokenHash));
      return toUser(found.user);
    },

    async revokeMcpToken(userId: string, now: Date): Promise<void> {
      await db
        .update(mcpTokens)
        .set({ revokedAt: now.toISOString() })
        .where(and(eq(mcpTokens.userId, userId), isNull(mcpTokens.revokedAt)));
    },
  };
}

export type AccountRepository = ReturnType<typeof createAccountRepository>;
