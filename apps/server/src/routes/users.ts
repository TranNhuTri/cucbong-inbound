import { createUserRequestSchema, inviteLinkResponseSchema, updateUserRequestSchema, userListResponseSchema } from "@cucbong/core";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticate, requireManager, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { createUserWithInvite, issueInviteLink, updateUserAsManager } from "../services/user-service";

// Everything here is for managers: accounts are created and controlled by them.
export function userRoutes(context: AppContext) {
  const { accounts, config, now } = context;
  const manager = [authenticate({ accounts, now }, ["session"]), requireManager] as const;

  return new Hono<AuthEnv>()
    .get("/users", ...manager, async (c) => c.json(userListResponseSchema.parse({ users: await accounts.listUsersWithMcpToken() })))
    .post("/users", ...manager, async (c) => {
      const body = createUserRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Thông tin tài khoản không hợp lệ");
      const created = await createUserWithInvite(accounts, body.data, config.appOrigin, now());
      if (created.status === "email_taken") return apiError(c, 409, "email_taken", "Email này đã có tài khoản");
      return c.json(inviteLinkResponseSchema.parse(created.result), 201);
    })
    .patch("/users/:id", ...manager, async (c) => {
      const body = updateUserRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return apiError(c, 400, "validation", "Thông tin cập nhật không hợp lệ");
      const result = await updateUserAsManager(accounts, c.get("user").id, c.req.param("id"), body.data, now());
      if (result.status === "not_found") return apiError(c, 404, "not_found", "Không tìm thấy tài khoản");
      if (result.status === "forbidden") return apiError(c, 403, "forbidden", "Không thể khóa hoặc hạ quyền quản lý cuối cùng hoặc chính bạn");
      return c.json(result.user);
    })
    // A new link for a person who forgot the password; it cancels the previous one.
    .post("/users/:id/invite", ...manager, async (c) => {
      const user = await accounts.getUser(c.req.param("id"));
      if (!user) return apiError(c, 404, "not_found", "Không tìm thấy tài khoản");
      const link = await issueInviteLink(accounts, user.id, "reset", config.appOrigin, now());
      return c.json(inviteLinkResponseSchema.parse({ user, ...link }));
    })
    .delete("/users/:id/invite", ...manager, async (c) => {
      await accounts.revokeInvite(c.req.param("id"));
      return c.json({ ok: true });
    });
}
