import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/.output/**", "**/dist/**", "**/.wxt/**", "data/**", "apps/server/test/fixtures/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: [".codex/hooks/*.cjs"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    rules: {
      // Underscore prefix marks an intentionally unused argument.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Guidelines: no `any`; @ts-expect-error only with a reason.
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description", minimumDescriptionLength: 5 }],
    },
  },
  { files: ["apps/web/**/*.{ts,tsx}"], languageOptions: { globals: globals.browser }, plugins: { "react-hooks": reactHooks }, rules: {
      ...reactHooks.configs.recommended.rules,
      // OrderDetailPage assigns flushRef during render (existing code). Warn until it moves into an effect.
      "react-hooks/refs": "warn",
    },
  },
  { files: ["apps/extension/**/*.ts"], languageOptions: { globals: { ...globals.browser, chrome: "readonly" } } },
  { files: ["apps/server/**/*.ts", "scripts/**", "*.js", "*.mjs", ".claude/**/*.mjs"], languageOptions: { globals: globals.node } },
);
