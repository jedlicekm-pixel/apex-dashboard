/**
 * MANUAL verification against the real Google Spreadsheet.
 *
 * Run with:  npm run verify:sheets
 *
 * It is NOT part of `npm test`: it needs real service-account credentials and
 * network access. It performs READ-ONLY calls only - metadata and cell values.
 * It never writes, never sends mail, and never prints secret material.
 *
 * Without credentials it does not fail the run; it reports precisely what is
 * missing, because "unverifiable" and "broken" are different outcomes.
 */

import { describe, expect, it } from "vitest";

import { getSheetsEnvStatus } from "@/server/config/env";
import { LEGACY_LEAD_SHEETS } from "@/server/config/legacy-sheets";
import { buildDashboardMetricsReport } from "@/server/metrics/service";
import { checkSheetsAccess } from "@/server/sheets/access-check";
import { GoogleSheetsReadOnlyClient } from "@/server/sheets/read-only-client";

const env = getSheetsEnvStatus();
const log = (...args: unknown[]) => {
  process.stdout.write(`${args.map((a) => String(a)).join(" ")}\n`);
};

describe("service account access to the real spreadsheet", () => {
  it("reports the credential state without revealing values", () => {
    log("[verify] credentials configured:", env.configured);
    log("[verify] service account:", env.serviceAccountEmail ?? "(none)");
    log("[verify] spreadsheet id:", env.spreadsheetId, `(from ${env.spreadsheetIdSource})`);
    if (!env.configured) {
      log("[verify] missing env variables:", env.missing.join(", "));
    }
    expect(typeof env.configured).toBe("boolean");
  });

  it("attempts a read-only metadata call and reports the outcome", async () => {
    const client = new GoogleSheetsReadOnlyClient();
    const report = await checkSheetsAccess(client);

    log("[verify] access status:", report.status);
    log("[verify] detail:", report.detail);
    log("[verify] spreadsheet title:", report.spreadsheetTitle ?? "(unknown)");
    log(
      "[verify] lead sheets found:",
      report.foundLeadSheets.length,
      "of",
      LEGACY_LEAD_SHEETS.length,
    );
    if (report.missingLeadSheets.length > 0 && report.status === "VERIFIED") {
      log("[verify] MISSING lead sheets:", report.missingLeadSheets.join(" | "));
    }
    if (report.unmappedSheets.length > 0) {
      log("[verify] UNMAPPED sheets in the file:", report.unmappedSheets.join(" | "));
    }

    expect(report.readOnlyEnforced).toBe(true);
    expect([
      "VERIFIED",
      "MISSING_CREDENTIALS",
      "ACCESS_DENIED",
      "SPREADSHEET_NOT_FOUND",
      "UNVERIFIED",
    ]).toContain(report.status);
  });

  it("prints the live metric report against the benchmark, when readable", async () => {
    const report = await buildDashboardMetricsReport();

    if (!report.legacyRowMetrics) {
      log("[verify] no live metrics, source unreadable:", report.sheetsAccess.status);
      expect(report.legacyRowMetrics).toBeNull();
      return;
    }

    log("[verify] === per sheet: benchmark vs actual (delta) ===");
    for (const c of report.perSheetBenchmark) {
      log(
        `[verify] ${c.label}\n` +
          `         leads     ${c.leadRows.benchmark} -> ${c.leadRows.actual} (${c.leadRows.delta})\n` +
          `         contacted ${c.contactedRows.benchmark} -> ${c.contactedRows.actual} (${c.contactedRows.delta})\n` +
          `         replied   ${c.repliedRows.benchmark} -> ${c.repliedRows.actual} (${c.repliedRows.delta})`,
      );
    }
    log("[verify] === totals ===", JSON.stringify(report.totalBenchmark, null, 2));
    log(
      "[verify] source rows:", report.legacyRowMetrics.total.sourceRows,
      "| unique e-mails:", report.dedupe.uniqueNormalizedEmails,
      "| companies:", report.domainMetricsTotal?.uniqueCompanies,
      "| brand leads:", report.domainMetricsTotal?.brandLeads,
      "| duplicates:", report.dedupe.duplicateRowCount,
      "| ambiguous:", report.dedupe.reviewItemCount,
    );

    expect(report.legacyRowMetrics.total.recordedClients).toBe(0);
  });
});
