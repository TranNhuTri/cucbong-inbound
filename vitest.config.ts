import { defineConfig } from "vitest/config";

// One runner for the whole repo. The extension has tests for its pure helpers only (lib/); the rest is verified by running it.
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/server/src/**/*.test.ts", "apps/server/test/**/*.test.ts", "apps/web/src/**/*.test.ts", "apps/extension/lib/**/*.test.ts"],
    environment: "node",
    // Many server tests start an in-memory Postgres (PGlite, WASM) or hash passwords with scrypt. On a small CI runner,
    // with files running in parallel, any of them can pass 5 seconds without being wrong, and a different one fails each run.
    // A generous limit stops those false failures; a test that really hangs still fails, after 30 seconds.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
