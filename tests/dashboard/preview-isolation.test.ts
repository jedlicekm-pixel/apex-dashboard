/**
 * Preview mode must be inert: no writes, no credentials, no database.
 *
 * Two kinds of proof:
 *   - behavioural: the live-source check is never even reached in preview mode;
 *   - structural: the dashboard server modules cannot perform I/O, verified by
 *     reading their source, so a future edit that adds a write or a Sheets call
 *     turns this test red.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `vi.hoisted` so the spy exists before the hoisted `vi.mock` factory runs.
const { getSheetsEnvStatus } = vi.hoisted(() => ({
  getSheetsEnvStatus: vi.fn(() => ({
    configured: false,
    serviceAccountEmail: null as string | null,
    spreadsheetId: "TEST-SPREADSHEET-ID",
    spreadsheetIdSource: "default" as "default" | "env",
    missing: ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY"],
  })),
}));

vi.mock("@/server/config/env", () => ({
  getSheetsEnvStatus,
  hasEnv: vi.fn(() => false),
  readSecret: vi.fn(() => undefined),
  normalizePrivateKey: (key: string) => key,
  SHEETS_ENV: {
    serviceAccountEmail: "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    privateKey: "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
    spreadsheetId: "GOOGLE_SHEETS_SPREADSHEET_ID",
  },
  APP_ENV: { appPassword: "APP_PASSWORD", authToken: "AUTH_TOKEN" },
}));

const { getDashboardSnapshot } = await import("@/server/dashboard/snapshot-service");
const { PREVIEW_MODE_ENV } = await import("@/server/dashboard/preview-mode");
const { buildPreviewSnapshot } = await import(
  "@/server/dashboard/preview/build-preview-snapshot"
);

const NOW = "2026-07-26T10:00:00.000Z";

describe("preview mode never touches the live source", () => {
  beforeEach(() => {
    getSheetsEnvStatus.mockClear();
  });

  it("does not even inspect the Sheets configuration in preview mode", () => {
    const snapshot = getDashboardSnapshot({
      env: { [PREVIEW_MODE_ENV]: "true" },
      now: () => NOW,
    });
    expect(snapshot.source.mode).toBe("preview");
    expect(getSheetsEnvStatus).not.toHaveBeenCalled();
  });

  it("does inspect it when preview is off, and reports unavailable", () => {
    const snapshot = getDashboardSnapshot({ env: {}, now: () => NOW });
    expect(getSheetsEnvStatus).toHaveBeenCalledTimes(1);
    expect(snapshot.source.mode).toBe("unavailable");
  });

  it("builds a full preview snapshot with no credentials in the environment", () => {
    // Nothing but the preview flag is present — no APP_PASSWORD, no Google keys.
    const snapshot = getDashboardSnapshot({
      env: { [PREVIEW_MODE_ENV]: "true" },
      now: () => NOW,
    });
    expect(snapshot.totals).not.toBeNull();
    expect(snapshot.brands).toHaveLength(4);
  });

  it("builds the preview snapshot as a pure function, with no environment at all", () => {
    const snapshot = buildPreviewSnapshot({
      brandId: null,
      periodId: "6m",
      generatedAt: NOW,
    });
    expect(snapshot.source.mode).toBe("preview");
    expect(snapshot.totals).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Structural guarantees
// ---------------------------------------------------------------------------

const DASHBOARD_DIR = resolve(process.cwd(), "src/server/dashboard");

/**
 * Strip comments before scanning.
 *
 * The modules under test document in prose that they avoid `Math.random()` and
 * `Date.now()`; a naive substring scan would flag that documentation as a
 * violation. Only executable code is checked.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...collectFiles(full));
    else if (full.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("structural: the dashboard data layer cannot write anywhere", () => {
  const files = collectFiles(DASHBOARD_DIR);

  it("finds the dashboard server modules", () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("never issues an HTTP %s", (verb) => {
    for (const file of files) {
      const source = stripComments(readFileSync(file, "utf8"));
      expect(source).not.toMatch(new RegExp(`method\\s*:\\s*["'\`]${verb}`, "i"));
    }
  });

  it("never imports the Google Sheets transport", () => {
    for (const file of files) {
      const source = stripComments(readFileSync(file, "utf8"));
      expect(source).not.toContain("sheets/read-only-client");
      expect(source).not.toContain("sheets/auth");
      expect(source).not.toContain("googleapis.com");
    }
  });

  it("never imports a repository or the SQL schema", () => {
    for (const file of files) {
      const source = stripComments(readFileSync(file, "utf8"));
      expect(source).not.toContain("@/server/repositories");
      expect(source).not.toContain("schema.sql");
    }
  });

  it("uses no fetch, no filesystem and no database client", () => {
    for (const file of files) {
      const source = stripComments(readFileSync(file, "utf8"));
      expect(source).not.toMatch(/\bfetch\s*\(/);
      expect(source).not.toContain("node:fs");
      expect(source).not.toContain("require(");
    }
  });

  it("keeps the preview dataset free of nondeterminism", () => {
    const previewFiles = files.filter((f) => f.includes("preview"));
    expect(previewFiles.length).toBeGreaterThan(0);
    for (const file of previewFiles) {
      const code = stripComments(readFileSync(file, "utf8"));
      expect(code).not.toContain("Math.random");
      expect(code).not.toContain("Date.now");
      // `new Date(...)` with an argument is fine; a bare `new Date()` is not.
      expect(code).not.toMatch(/new Date\(\s*\)/);
    }
  });
});
