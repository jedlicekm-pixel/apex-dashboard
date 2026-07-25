/**
 * ESLint flat config.
 *
 * Added in Phase 1 because the project declared a `lint` script but had no
 * ESLint dependency and no configuration, so `npm run lint` could not run.
 *
 * Decisions worth recording:
 *   - `eslint-config-next` is pinned to ^15 to MATCH the installed Next 15.5.
 *     npm's default `latest` pulled v16, whose React Compiler rules
 *     (react-hooks/set-state-in-effect, react-hooks/refs) were never applied to
 *     this codebase and reported 22 errors in pre-existing UI files. Linting a
 *     Next 15 app with Next 16 rules is a version mismatch, not a finding.
 *   - v15 ships an eslintrc-style config, so `FlatCompat` is the correct bridge
 *     here. (With the v16 flat config it must NOT be used - the shim then fails
 *     with "Converting circular structure to JSON".)
 *
 * No custom rules are added, so no new style constraints are imposed on the
 * pre-existing codebase.
 */
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // Plain SQL, not JavaScript.
      "src/server/db/**",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
];

export default config;
