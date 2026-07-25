/**
 * Server-only environment access.
 *
 * SECURITY RULES enforced by this module:
 *   - Secret VALUES never leave it. Callers get presence booleans and
 *     non-sensitive values (an account e-mail, a spreadsheet id) only.
 *   - The private key is read exactly once, inside the Sheets auth code, via
 *     `readSecret()`. It is never returned by a status function, never logged,
 *     never serialised into an API response.
 *   - Nothing here is importable from a client component: the module throws if
 *     it is evaluated in a browser bundle.
 *
 * This file also documents the full env schema the new data layer expects, so
 * `.env.example` and this module cannot drift apart.
 */

import { LEGACY_SPREADSHEET_ID } from "@/server/config/legacy-sheets";

if (typeof window !== "undefined") {
  throw new Error(
    "@/server/config/env was imported into client code. Server configuration " +
      "and credentials must never reach the browser bundle.",
  );
}

/** Env var names for the Google Sheets read-only integration. */
export const SHEETS_ENV = {
  serviceAccountEmail: "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  privateKey: "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
  spreadsheetId: "GOOGLE_SHEETS_SPREADSHEET_ID",
} as const;

/** Existing auth vars already used by the app (middleware + /api/login). */
export const APP_ENV = {
  appPassword: "APP_PASSWORD",
  authToken: "AUTH_TOKEN",
} as const;

function raw(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Read a secret value. The ONLY sanctioned way to obtain one.
 *
 * Callers must use the result immediately (e.g. to sign a JWT) and must not
 * store it, return it or log it.
 */
export function readSecret(name: string): string | undefined {
  return raw(name);
}

export function hasEnv(name: string): boolean {
  return raw(name) !== undefined;
}

/**
 * PEM keys are usually stored in `.env` with literal `\n` sequences. Restore
 * real newlines, otherwise JWT signing fails with an opaque error.
 */
export function normalizePrivateKey(key: string): string {
  return key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
}

export interface SheetsEnvStatus {
  /** True when both the account e-mail and the private key are present. */
  readonly configured: boolean;
  /** Non-secret: which service account identity is configured, if any. */
  readonly serviceAccountEmail: string | null;
  readonly spreadsheetId: string;
  /** Whether the spreadsheet id came from env or from the built-in default. */
  readonly spreadsheetIdSource: "env" | "default";
  /** Names (never values) of the variables that are missing. */
  readonly missing: readonly string[];
}

/**
 * Report whether Google Sheets credentials are available — without revealing
 * them. Safe to include in an API response and in logs.
 */
export function getSheetsEnvStatus(): SheetsEnvStatus {
  const missing: string[] = [];
  const email = raw(SHEETS_ENV.serviceAccountEmail);
  if (!email) missing.push(SHEETS_ENV.serviceAccountEmail);
  if (!raw(SHEETS_ENV.privateKey)) missing.push(SHEETS_ENV.privateKey);

  const envSpreadsheetId = raw(SHEETS_ENV.spreadsheetId);

  return {
    configured: missing.length === 0,
    serviceAccountEmail: email ?? null,
    spreadsheetId: envSpreadsheetId ?? LEGACY_SPREADSHEET_ID,
    spreadsheetIdSource: envSpreadsheetId ? "env" : "default",
    missing,
  };
}
