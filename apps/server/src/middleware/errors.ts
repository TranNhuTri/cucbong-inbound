import type { ApiErrorCode } from "@cucbong/core";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

// Every error answer has the same shape (apiErrorSchema): a code for the program, a Vietnamese message for the person.
export function apiError(c: Context, status: ContentfulStatusCode, error: ApiErrorCode, message: string): Response {
  return c.json({ error, message }, status);
}
