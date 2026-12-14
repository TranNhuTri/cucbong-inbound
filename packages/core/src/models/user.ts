import { z } from "zod";

// Trim and lowercase first, then validate: z.email().trim() would reject " a@b.com" before trimming.
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const roleSchema = z.enum(["manager", "staff"]);

export const userStatusSchema = z.enum(["active", "disabled"]);

// Public view of a user. Password hash and sessions stay on the server and are not part of any schema here.
export const userSchema = z.object({
  id: z.string().min(1),
  email: emailSchema,
  displayName: z.string().trim().min(1).max(100),
  role: roleSchema,
  status: userStatusSchema,
  createdAt: z.iso.datetime(),
  lastSignInAt: z.iso.datetime().nullable(),
});

export type Role = z.infer<typeof roleSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;
export type User = z.infer<typeof userSchema>;
