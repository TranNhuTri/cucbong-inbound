import { describe, expect, it } from "vitest";
import { ApiError, apiErrorFrom, hasCode } from "./errors";

describe("apiErrorFrom", () => {
  it("keeps the code and the Vietnamese message the server sent", () => {
    const error = apiErrorFrom(409, { error: "version_conflict", message: "Người khác vừa sửa" });
    expect(error).toMatchObject({ status: 409, code: "version_conflict", message: "Người khác vừa sửa" });
    expect(hasCode(error, "version_conflict")).toBe(true);
    expect(hasCode(error, "forbidden")).toBe(false);
  });

  it("falls back to the status when the body is not the standard shape", () => {
    expect(apiErrorFrom(500, null)).toMatchObject({ status: 500, code: null, message: "HTTP 500" });
    expect(apiErrorFrom(502, { error: "something_new", message: "x" }).code).toBeNull();
  });

  it("is not confused by other errors", () => {
    expect(hasCode(new Error("x"), "forbidden")).toBe(false);
    expect(new ApiError(0, null, "offline").status).toBe(0);
  });
});
