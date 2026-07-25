/**
 * Service-account access verification.
 *
 * Reports exactly one honest state. It never pretends a read succeeded, never
 * falls back to credentials from anywhere else, and never creates credentials.
 */

import { getSheetsEnvStatus } from "@/server/config/env";
import {
  legacyLeadSheetNames,
  NON_LEAD_SHEETS,
  normalizeSheetName,
} from "@/server/config/legacy-sheets";
import type { SheetsReadOnlyTransport } from "@/server/sheets/read-only-client";

export type SheetsAccessStatus =
  /** Metadata was read and the expected sheets are present. */
  | "VERIFIED"
  /** Credentials are not configured in this project. */
  | "MISSING_CREDENTIALS"
  /** Credentials exist but Google refused them or refused the spreadsheet. */
  | "ACCESS_DENIED"
  /** The spreadsheet id does not resolve. */
  | "SPREADSHEET_NOT_FOUND"
  /** Something else prevented a conclusion (network, quota, malformed reply). */
  | "UNVERIFIED";

export interface SheetsAccessReport {
  readonly status: SheetsAccessStatus;
  /** Technical explanation, free of secret material. */
  readonly detail: string;
  readonly spreadsheetId: string;
  readonly spreadsheetTitle: string | null;
  /** Non-secret identity of the configured service account, if any. */
  readonly serviceAccountEmail: string | null;
  /** Env var names that need setting. Names only. */
  readonly missingEnv: readonly string[];
  /** Mapped lead sheets that were found in the spreadsheet. */
  readonly foundLeadSheets: readonly string[];
  /** Mapped lead sheets that are configured but absent from the spreadsheet. */
  readonly missingLeadSheets: readonly string[];
  /** Sheets present in the spreadsheet that our map does not know about. */
  readonly unmappedSheets: readonly string[];
  /** Always true in Phase 1 — the client cannot perform a write at all. */
  readonly readOnlyEnforced: true;
}

export async function checkSheetsAccess(
  transport: SheetsReadOnlyTransport,
  spreadsheetIdOverride?: string,
): Promise<SheetsAccessReport> {
  const env = getSheetsEnvStatus();
  const spreadsheetId = spreadsheetIdOverride ?? env.spreadsheetId;

  const base = {
    spreadsheetId,
    spreadsheetTitle: null,
    serviceAccountEmail: env.serviceAccountEmail,
    missingEnv: env.missing,
    foundLeadSheets: [] as string[],
    missingLeadSheets: legacyLeadSheetNames(),
    unmappedSheets: [] as string[],
    readOnlyEnforced: true as const,
  };

  if (!env.configured) {
    return {
      ...base,
      status: "MISSING_CREDENTIALS",
      detail:
        "Google service-account credentials are not present in this project's " +
        `environment. Missing variables: ${env.missing.join(", ")}. ` +
        "Access to the spreadsheet therefore could not be tested.",
    };
  }

  const metadata = await transport.getSpreadsheetMetadata(spreadsheetId);
  if (!metadata.ok) {
    const { error } = metadata;
    const status: SheetsAccessStatus =
      error.kind === "FORBIDDEN"
        ? "ACCESS_DENIED"
        : error.kind === "NOT_FOUND"
          ? "SPREADSHEET_NOT_FOUND"
          : error.kind === "MISSING_CREDENTIALS"
            ? "MISSING_CREDENTIALS"
            : "UNVERIFIED";
    return {
      ...base,
      status,
      detail:
        status === "ACCESS_DENIED"
          ? "Google returned 403. The service account is authenticated but has " +
            "not been granted access to this spreadsheet — share the spreadsheet " +
            `with ${env.serviceAccountEmail ?? "the configured service account"}. ` +
            `(${error.detail})`
          : error.detail,
    };
  }

  const presentNormalized = new Map(
    metadata.value.tabs.map((tab) => [normalizeSheetName(tab.title), tab.title]),
  );
  const expected = legacyLeadSheetNames();
  const found: string[] = [];
  const missing: string[] = [];
  for (const name of expected) {
    if (presentNormalized.has(normalizeSheetName(name))) found.push(name);
    else missing.push(name);
  }

  const knownNormalized = new Set([
    ...expected.map(normalizeSheetName),
    ...NON_LEAD_SHEETS.map(normalizeSheetName),
  ]);
  const unmapped = metadata.value.tabs
    .filter((tab) => !knownNormalized.has(normalizeSheetName(tab.title)))
    .map((tab) => tab.title);

  return {
    ...base,
    status: "VERIFIED",
    detail:
      `Read spreadsheet metadata successfully. ${found.length} of ${expected.length} ` +
      `mapped lead sheets are present. Only read-only scope was requested.`,
    spreadsheetTitle: metadata.value.title,
    foundLeadSheets: found,
    missingLeadSheets: missing,
    unmappedSheets: unmapped,
  };
}
