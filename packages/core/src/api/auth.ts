import { z } from "zod";
import { emailSchema, userSchema } from "../models/user";

export const PASSWORD_MIN_LENGTH = 10;
// Upper bound so a huge body cannot make the password hash slow.
const PASSWORD_MAX_LENGTH = 1024;

export const signInRequestSchema = z.object({
  email: emailSchema,
  // No minimum here: sign-in must not reveal the password rules.
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

// Returned by sign-in and by GET /api/me.
export const sessionResponseSchema = z.object({ user: userSchema });

// Used after an invite or reset link; `token` is the one from the link.
export const setPasswordRequestSchema = z.object({
  token: z.string().min(1).max(256),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

export type SignInRequest = z.infer<typeof signInRequestSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type SetPasswordRequest = z.infer<typeof setPasswordRequestSchema>;
