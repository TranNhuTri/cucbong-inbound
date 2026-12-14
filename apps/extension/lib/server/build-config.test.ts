import { describe, expect, it } from "vitest";
import { resolveServerUrl, serverMatchPattern } from "./build-config";

describe("resolveServerUrl", () => {
  it("uses the given address and drops a trailing slash or path", () => {
    expect(resolveServerUrl({ VITE_SERVER_URL: "https://app.example.com/", MODE: "production" })).toBe("https://app.example.com");
  });

  it("falls back to localhost only outside a production build", () => {
    expect(resolveServerUrl({ MODE: "development" })).toBe("http://localhost:5688");
    expect(() => resolveServerUrl({ MODE: "production" })).toThrow(/VITE_SERVER_URL/);
  });

  it("allows http for localhost only", () => {
    expect(resolveServerUrl({ VITE_SERVER_URL: "http://localhost:5688", MODE: "production" })).toBe("http://localhost:5688");
    expect(() => resolveServerUrl({ VITE_SERVER_URL: "http://app.example.com", MODE: "production" })).toThrow(/https/);
  });

  it("rejects text that is not a URL", () => {
    expect(() => resolveServerUrl({ VITE_SERVER_URL: "app.example.com", MODE: "development" })).toThrow(/not a URL/);
  });
});

describe("serverMatchPattern", () => {
  it("makes a match pattern for the whole origin, without the port", () => {
    expect(serverMatchPattern("https://app.example.com")).toBe("https://app.example.com/*");
    expect(serverMatchPattern("http://localhost:5688")).toBe("http://localhost/*");
  });
});
