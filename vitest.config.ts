import { defineConfig } from "vitest/config";

// One runner for the whole repo. The extension has tests for its pure helpers only (lib/); the rest is verified by running it.
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/server/src/**/*.test.ts", "apps/server/test/**/*.test.ts", "apps/web/src/**/*.test.ts", "apps/extension/lib/**/*.test.ts"],
    environment: "node",
  },
});
