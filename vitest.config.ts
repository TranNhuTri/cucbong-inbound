import { defineConfig } from "vitest/config";

// One runner for the whole repo. The extension has no tests yet; its code is verified by running it.
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/server/src/**/*.test.ts", "apps/server/test/**/*.test.ts", "apps/web/src/**/*.test.ts"],
    environment: "node",
  },
});
