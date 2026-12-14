import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({ port: 5688, databaseUrl: "data/pglite" });
  });

  it("reads PORT and DATABASE_URL from the environment", () => {
    expect(loadConfig({ PORT: "6000", DATABASE_URL: "postgres://localhost/test" })).toEqual({ port: 6000, databaseUrl: "postgres://localhost/test" });
  });

  it("rejects an invalid port", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow();
  });
});
