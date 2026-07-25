import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mirrors the `@/*` → `./src/*` alias in tsconfig.json.
    alias: { "@": resolve(__dirname, "./src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // `*.manual.test.ts` needs real credentials and network access, so it is
    // never part of the normal suite. Run it with `npm run verify:sheets`.
    exclude: ["tests/**/*.manual.test.ts", "node_modules/**", ".next/**"],
  },
});
