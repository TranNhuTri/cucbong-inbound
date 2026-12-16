import { z } from "zod";
import { emailSchema, roleSchema, userSchema, userStatusSchema } from "../models/user";

export const createUserRequestSchema = z.object({
  email: emailSchema,
  displayName: z.string().trim().min(1).max(100),
  role: roleSchema,
});

export const updateUserRequestSchema = z
  .object({ role: roleSchema.optional(), status: userStatusSchema.optional() })
  .refine((update) => update.role !== undefined || update.status !== undefined, { message: "Nothing to update" });

// Same response for a new invite and for a password reset; the link works once.
export const inviteLinkResponseSchema = z.object({
  user: userSchema,
  inviteUrl: z.url(),
  expiresAt: z.iso.datetime(),
});

// hasMcpToken lets the manager see who has an active MCP token.
export const userListItemSchema = userSchema.extend({ hasMcpToken: z.boolean().optional() });

export const userListResponseSchema = z.object({ users: z.array(userListItemSchema) });

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;
export type InviteLinkResponse = z.infer<typeof inviteLinkResponseSchema>;
export type UserListResponse = z.infer<typeof userListResponseSchema>;
