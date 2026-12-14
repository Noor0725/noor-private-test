import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    "dist/**",
    "dist-showcase/**",
    "public/noor-visual/**",
    "public/noor-visual-sw.js",
    "public/**/vendor/**",
    "vendor/**",
    "lib/noor/shell*.mjs",
    "qa/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
  ]),
  {
    files: ["public/**/*.js"],
    languageOptions: {globals: {...globals.browser, ...globals.worker}},
    rules: {"no-undef": "error"},
  },
  {
    files: ["lib/noor/*.mjs", "worker/*.mjs"],
    languageOptions: {globals: {...globals.worker, HTMLRewriter: "readonly", Buffer: "readonly"}},
    rules: {"no-undef": "error"},
  },
  {
    files: ["**/*.cjs"],
    rules: {"@typescript-eslint/no-require-imports": "off"},
  },
  {
    // DOM test doubles expose the most recent instance to their harness.
    files: ["tests/**/*.mjs"],
    rules: {"@typescript-eslint/no-this-alias": "off"},
  },
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
