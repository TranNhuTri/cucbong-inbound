import { apiErrorSchema, type ApiErrorCode } from "@cucbong/core";

// An answer the server gave in the standard error shape, or a failure to reach it (status 0).
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | null,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiErrorFrom(status: number, body: unknown): ApiError {
  const parsed = apiErrorSchema.safeParse(body);
  return parsed.success ? new ApiError(status, parsed.data.error, parsed.data.message) : new ApiError(status, null, `HTTP ${status}`);
}

export const hasCode = (error: unknown, code: ApiErrorCode): boolean => error instanceof ApiError && error.code === code;
