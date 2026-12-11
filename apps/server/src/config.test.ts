import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({ port: 5688, dbPath: "data/app.db" });
  });

  it("reads PORT and DB_PATH from the environment", () => {
    expect(loadConfig({ PORT: "6000", DB_PATH: "tmp/test.db" })).toEqual({ port: 6000, dbPath: "tmp/test.db" });
  });

  it("rejects an invalid port", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow();
  });
});
