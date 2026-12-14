import { z } from "zod";

// The code tells web and extension what to do; the message is Vietnamese text for the user.
export const apiErrorCodeSchema = z.enum([
  "unauthorized",
  "forbidden",
  "validation",
  // Someone saved the order after the editor loaded it; the editor reloads and retries.
  "version_conflict",
  "lock_held",
  "rate_limited",
  "invite_invalid",
  "email_taken",
  "not_found",
]);

export const apiErrorSchema = z.object({
  error: apiErrorCodeSchema,
  message: z.string(),
});

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
