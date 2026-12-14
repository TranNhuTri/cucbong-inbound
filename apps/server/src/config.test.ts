import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({ port: 5688, databaseUrl: "data/pglite", appOrigin: "http://localhost:5688", trustProxy: false });
  });

  it("reads PORT and DATABASE_URL from the environment", () => {
    expect(loadConfig({ PORT: "6000", DATABASE_URL: "postgres://localhost/test" })).toEqual({ port: 6000, databaseUrl: "postgres://localhost/test", appOrigin: "http://localhost:5688", trustProxy: false });
  });

  it("reads APP_ORIGIN (without a trailing slash) and TRUST_PROXY", () => {
    const config = loadConfig({ APP_ORIGIN: "https://inbound.example.com/", TRUST_PROXY: "true" });
    expect(config).toMatchObject({ appOrigin: "https://inbound.example.com", trustProxy: true });
  });

  it("rejects an APP_ORIGIN that is not a URL and a TRUST_PROXY that is not true or false", () => {
    expect(() => loadConfig({ APP_ORIGIN: "inbound" })).toThrow();
    expect(() => loadConfig({ TRUST_PROXY: "yes" })).toThrow();
  });

  it("treats an empty value as not set, so the .env template works as it is", () => {
    expect(loadConfig({ DATABASE_URL: "", APP_ORIGIN: "", PORT: "" })).toEqual(loadConfig({}));
  });

  it("rejects an invalid port", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow();
  });
});
