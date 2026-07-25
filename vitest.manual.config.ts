/**
 * Config for MANUAL verification runs only (`npm run verify:sheets`).
 *
 * These tests talk to the real Google Sheets API and need real credentials, so
 * they must never run as part of `npm test`. They are read-only.
 */
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": resolve(__dirname, "./src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.manual.test.ts"],
    testTimeout: 60_000,
  },
});
