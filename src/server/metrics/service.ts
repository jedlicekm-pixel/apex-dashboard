/**
 * The authoritative dashboard metrics service.
 *
 * This is the ONLY place the numbers are produced. API routes serialise what it
 * returns; the frontend renders it. No React component may re-derive what
 * "contacted", "replied" or "available" means — that definition lives here and
 * in the domain rules, so it cannot fork between server and UI.
 *
 * Phase 1 boundaries respected by this module:
 *   - Google Sheets is read via a read-only transport, nothing is written;
 *   - no data is persisted, no backfill or migration is performed;
 *   - when the source cannot be read, the report says so and returns no
 *     numbers rather than inventing any.
 *
 * PHASE 1.1: every read is wrapped in an ImportRun. Figures are produced only
 * from a COMPLETED run, and never from rows belonging to two different runs.
 */

import { BRANDS, getPerson, personDisplayName } from "@/server/config/brands";
import {
  LEGACY_LEAD_SHEETS,
  LEGACY_SPREADSHEET_NAME,
} from "@/server/config/legacy-sheets";
import { getMailboxConfigReport, type MailboxConfigReport } from "@/server/config/mailboxes";
import type { BrandId, ImportRun, ImportRunId } from "@/server/domain";
import { EMPTY_IMPORT_RUN_COUNTS } from "@/server/domain";
import {
  BRAND_BENCHMARKS,
  BENCHMARK_CAPTURED_LABEL,
  compareToBenchmark,
  DELTA_EXPLANATIONS,
  DISPUTED_AVAILABLE_ROWS,
  SHEET_BENCHMARKS,
  TOTAL_BENCHMARK,
  type BenchmarkComparison,
} from "@/server/metrics/benchmark";
import {
  computeDomainMetrics,
  type DomainMetrics,
} from "@/server/metrics/domain-metrics";
import {
  computeLegacyRowMetrics,
  type LegacyRowMetrics,
  type LegacyRowMetricsReport,
} from "@/server/metrics/legacy-row-metrics";
import { resolveMetricsSnapshot } from "@/server/metrics/snapshot";
import type { UnitOfWork } from "@/server/repositories/types";
import { checkSheetsAccess, type SheetsAccessReport } from "@/server/sheets/access-check";
import { buildHeaderMap } from "@/server/sheets/header-map";
import {
  GoogleSheetsReadOnlyClient,
  type SheetsReadOnlyTransport,
} from "@/server/sheets/read-only-client";
import {
  TRANSFORM_RULES_VERSION,
  transformSheets,
  type SheetInput,
  type TransformOutput,
} from "@/server/transform/pipeline";

export interface SheetLoadFailure {
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly errorKind: string;
  readonly detail: string;
}

/**
 * The availability funnel, stated step by step.
 *
 * Reported as a breakdown rather than one number so a disagreement can be
 * traced to the exact step that produced it. `repliedRows` is intentionally not
 * part of the subtraction — see legacy-row-metrics.ts.
 */
export interface AvailabilityBreakdown {
  readonly rawLeadRows: number;
  readonly contactedRows: number;
  readonly uncontactedRows: number;
  readonly invalidRows: number;
  readonly blockedRows: number;
  readonly duplicateRows: number;
  /** Row-level availability (legacy control definition). */
  readonly availableRows: number;
  /** Domain-level availability, after the availableLead rule. */
  readonly availableBrandLeads: number;
}

function buildAvailability(
  rows: LegacyRowMetrics,
  domain: DomainMetrics,
): AvailabilityBreakdown {
  return {
    rawLeadRows: rows.rawLeadRows,
    contactedRows: rows.contactedRows,
    uncontactedRows: rows.uncontactedRows,
    invalidRows: rows.invalidRows,
    blockedRows: rows.blockedRows,
    duplicateRows: rows.duplicateRows,
    availableRows: rows.availableRows,
    availableBrandLeads: domain.availableBrandLeads,
  };
}

export interface BrandReport {
  readonly brandId: BrandId;
  readonly displayName: string;
  readonly outreachStartedOn: string | null;
  readonly hasLeadSheet: boolean;
  readonly hasMailbox: boolean;
  readonly owners: readonly string[];
  readonly legacyRows: LegacyRowMetrics | null;
  readonly domain: DomainMetrics | null;
  readonly availability: AvailabilityBreakdown | null;
  readonly benchmark: BenchmarkComparison;
}

export interface DashboardMetricsReport {
  readonly generatedAt: string;
  readonly spreadsheet: { readonly id: string; readonly name: string };
  /** The run this report was produced from. Never RUNNING, never FAILED. */
  readonly importRun: ImportRun;
  readonly snapshot: {
    readonly importRunId: ImportRunId | null;
    readonly status: ImportRun["status"];
    readonly transformRulesVersion: string;
    readonly usable: boolean;
    readonly detail: string;
  };
  readonly sheetsAccess: SheetsAccessReport;
  readonly mailboxes: MailboxConfigReport;
  /** Null when the source could not be read at all. */
  readonly legacyRowMetrics: LegacyRowMetricsReport | null;
  readonly domainMetricsTotal: DomainMetrics | null;
  readonly availabilityTotal: AvailabilityBreakdown | null;
  readonly brands: readonly BrandReport[];
  readonly perSheetBenchmark: readonly BenchmarkComparison[];
  readonly totalBenchmark: BenchmarkComparison;
  readonly benchmarkNote: string;
  readonly disputedBenchmarks: typeof DISPUTED_AVAILABLE_ROWS;
  readonly deltaExplanations: readonly string[];
  readonly dedupe: {
    readonly uniqueNormalizedEmails: number | null;
    readonly duplicateRowCount: number | null;
    readonly reviewItemCount: number | null;
    readonly reviewItems: TransformOutput["dedupeReview"] | null;
  };
  readonly loadFailures: readonly SheetLoadFailure[];
  /** Warnings worth showing next to the numbers. */
  readonly warnings: readonly string[];
}

export interface BuildReportOptions {
  readonly transport?: SheetsReadOnlyTransport;
  /**
   * Pre-built sheet inputs. Used by tests and fixtures so the pipeline can be
   * exercised without credentials or network access.
   */
  readonly sheetInputs?: readonly SheetInput[];
  readonly work?: UnitOfWork | null;
  readonly now?: () => string;
  /** Deterministic id generation for tests. */
  readonly importRunId?: ImportRunId;
  /** Report a specific historical run instead of the latest completed one. */
  readonly snapshotImportRunId?: ImportRunId;
}

/**
 * Load every mapped lead sheet through the read-only transport.
 * `Templates` is never requested — it is not a lead sheet.
 */
async function loadSheetInputs(
  transport: SheetsReadOnlyTransport,
  spreadsheetId: string,
  fetchedAt: string,
  importRunId: ImportRunId,
): Promise<{ inputs: SheetInput[]; failures: SheetLoadFailure[]; warnings: string[] }> {
  const inputs: SheetInput[] = [];
  const failures: SheetLoadFailure[] = [];
  const warnings: string[] = [];

  for (const sheet of LEGACY_LEAD_SHEETS) {
    const result = await transport.getSheetValues(spreadsheetId, sheet.sheetName);
    if (!result.ok) {
      failures.push({
        sheetName: sheet.sheetName,
        brandId: sheet.brandId,
        errorKind: result.error.kind,
        detail: result.error.detail,
      });
      continue;
    }
    const rows = result.value.rows;
    if (rows.length === 0) {
      warnings.push(`sheet "${sheet.sheetName}" returned no rows at all`);
      continue;
    }
    const headerMap = buildHeaderMap(rows[0] ?? []);
    if (!headerMap.usable) {
      warnings.push(
        `sheet "${sheet.sheetName}" has unusable headers ` +
          `(missing: ${headerMap.missingRequiredFields.join(", ")}) — it was NOT counted`,
      );
    }
    if (headerMap.duplicateFields.length > 0) {
      warnings.push(
        `sheet "${sheet.sheetName}" has duplicate columns for ` +
          `${headerMap.duplicateFields.join(", ")}; the leftmost was used`,
      );
    }
    inputs.push({
      importRunId,
      spreadsheetId,
      sheetName: sheet.sheetName,
      brandId: sheet.brandId,
      ownerId: sheet.ownerId,
      headerMap,
      rows: rows.slice(1),
      firstDataRowNumber: 2,
      fetchedAt,
    });
  }

  return { inputs, failures, warnings };
}

export async function buildDashboardMetricsReport(
  options: BuildReportOptions = {},
): Promise<DashboardMetricsReport> {
  const now = options.now ?? (() => new Date().toISOString());
  const generatedAt = now();
  const transport = options.transport ?? new GoogleSheetsReadOnlyClient();
  const work = options.work ?? null;

  const sheetsAccess = await checkSheetsAccess(transport);
  const mailboxes = getMailboxConfigReport();

  const warnings: string[] = [];
  let failures: SheetLoadFailure[] = [];

  // --- import run ----------------------------------------------------------
  const importRunId =
    options.importRunId ?? options.sheetInputs?.[0]?.importRunId ?? `import-${generatedAt}`;
  const started: ImportRun = {
    id: importRunId,
    startedAt: generatedAt,
    completedAt: null,
    status: "RUNNING",
    spreadsheetId: sheetsAccess.spreadsheetId,
    transformRulesVersion: TRANSFORM_RULES_VERSION,
    counts: EMPTY_IMPORT_RUN_COUNTS,
    error: null,
  };
  if (work) {
    work.importRuns.start({
      id: started.id,
      startedAt: started.startedAt,
      spreadsheetId: started.spreadsheetId,
      transformRulesVersion: started.transformRulesVersion,
      counts: started.counts,
    });
  }

  // --- load ----------------------------------------------------------------
  let inputs: readonly SheetInput[] = options.sheetInputs ?? [];
  let loadError: string | null = null;

  if (!options.sheetInputs) {
    if (sheetsAccess.status === "VERIFIED") {
      const loaded = await loadSheetInputs(
        transport,
        sheetsAccess.spreadsheetId,
        generatedAt,
        importRunId,
      );
      inputs = loaded.inputs;
      failures = loaded.failures;
      warnings.push(...loaded.warnings);
      if (loaded.inputs.length === 0) {
        loadError = "no lead sheet could be read";
      }
    } else {
      loadError = `Google Sheets access is ${sheetsAccess.status}`;
      warnings.push(
        `Google Sheets could not be read (${sheetsAccess.status}). ` +
          "No row-level metric is reported — an unreadable source produces no " +
          "numbers, not zeros.",
      );
    }
  }

  for (const brandId of mailboxes.brandsWithoutMailbox) {
    warnings.push(
      `brand "${brandId}" has no configured outreach mailbox; its outreach ` +
        "figures are therefore not measurable",
    );
  }
  for (const entry of mailboxes.entries) {
    if (entry.status !== "CONFIGURED") {
      warnings.push(
        `mailbox for ${entry.ownerDisplayName} (${entry.brandId}) is ${entry.status}; ` +
          `set ${entry.missingEnv.join(", ")}`,
      );
    }
  }

  // --- transform -----------------------------------------------------------
  const transform: TransformOutput | null = inputs.length > 0 ? transformSheets(inputs) : null;

  // --- close the run -------------------------------------------------------
  let importRun: ImportRun;
  if (transform) {
    importRun = {
      ...started,
      status: "COMPLETED",
      completedAt: now(),
      counts: transform.counts,
    };
    if (work) work.importRuns.complete(importRun.id, importRun.counts, importRun.completedAt!);
  } else {
    const message = loadError ?? "no sheet input was provided";
    importRun = {
      ...started,
      status: "FAILED",
      completedAt: now(),
      error: message,
    };
    if (work) work.importRuns.fail(importRun.id, message, importRun.completedAt!);
  }

  // --- pick the snapshot ---------------------------------------------------
  // A FAILED or RUNNING run must never feed figures. With a unit of work the
  // resolver may fall back to an earlier COMPLETED run; without one, a failed
  // run simply yields no metrics.
  let snapshotDetail =
    importRun.status === "COMPLETED"
      ? `reporting import run ${importRun.id} (COMPLETED)`
      : `import run ${importRun.id} is ${importRun.status}; no figures are reported`;
  let snapshotRunId: ImportRunId | null =
    importRun.status === "COMPLETED" ? importRun.id : null;

  if (work) {
    const resolved = resolveMetricsSnapshot(work.importRuns, options.snapshotImportRunId);
    if (resolved.ok) {
      snapshotRunId = resolved.run.id;
      snapshotDetail = `reporting import run ${resolved.run.id} (COMPLETED)`;
    } else {
      snapshotRunId = null;
      snapshotDetail = resolved.detail;
    }
  }

  const reportable = transform !== null && snapshotRunId === importRun.id;
  if (!reportable && transform !== null) {
    warnings.push(
      `figures suppressed: the current run ${importRun.id} is not the resolved ` +
        `snapshot (${snapshotRunId ?? "none"})`,
    );
  }

  const legacyRowMetrics = reportable && transform ? computeLegacyRowMetrics(transform) : null;
  const domainMetricsTotal =
    reportable && transform ? computeDomainMetrics({ transform, work }) : null;
  const availabilityTotal =
    legacyRowMetrics && domainMetricsTotal
      ? buildAvailability(legacyRowMetrics.total, domainMetricsTotal)
      : null;

  const sheetsByBrand = new Set(LEGACY_LEAD_SHEETS.map((s) => s.brandId));
  const mailboxBrands = new Set(
    mailboxes.entries.filter((e) => e.mailbox !== null).map((e) => e.brandId),
  );

  const brands: BrandReport[] = BRANDS.map((brand) => {
    const owners = LEGACY_LEAD_SHEETS.filter((s) => s.brandId === brand.id)
      .map((s) => {
        const person = getPerson(s.ownerId);
        return person ? personDisplayName(person) : s.ownerId;
      })
      .filter((name, index, all) => all.indexOf(name) === index);

    const legacyRows = legacyRowMetrics ? legacyRowMetrics.perBrand[brand.id] : null;
    const domain =
      reportable && transform
        ? computeDomainMetrics({ transform, work, brandId: brand.id })
        : null;

    return {
      brandId: brand.id,
      displayName: brand.displayName,
      outreachStartedOn: brand.outreachStartedOn,
      hasLeadSheet: sheetsByBrand.has(brand.id),
      hasMailbox: mailboxBrands.has(brand.id),
      owners,
      legacyRows,
      domain,
      availability: legacyRows && domain ? buildAvailability(legacyRows, domain) : null,
      benchmark: compareToBenchmark(brand.displayName, BRAND_BENCHMARKS[brand.id], {
        leadRows: legacyRows ? legacyRows.rawLeadRows : null,
        contactedRows: legacyRows ? legacyRows.contactedRows : null,
        repliedRows: legacyRows ? legacyRows.repliedRows : null,
        availableRows: legacyRows ? legacyRows.availableRows : null,
      }),
    };
  });

  const perSheetBenchmark: BenchmarkComparison[] = SHEET_BENCHMARKS.map((benchmark) => {
    const actual = legacyRowMetrics?.perSheet.find(
      (s) => s.sheetName === benchmark.sheetName,
    );
    return compareToBenchmark(benchmark.sheetName, benchmark, {
      leadRows: actual ? actual.metrics.rawLeadRows : null,
      contactedRows: actual ? actual.metrics.contactedRows : null,
      repliedRows: actual ? actual.metrics.repliedRows : null,
      availableRows: actual ? actual.metrics.availableRows : null,
    });
  });

  return {
    generatedAt,
    spreadsheet: { id: sheetsAccess.spreadsheetId, name: LEGACY_SPREADSHEET_NAME },
    importRun,
    snapshot: {
      importRunId: snapshotRunId,
      status: importRun.status,
      transformRulesVersion: TRANSFORM_RULES_VERSION,
      usable: reportable,
      detail: snapshotDetail,
    },
    sheetsAccess,
    mailboxes,
    legacyRowMetrics,
    domainMetricsTotal,
    availabilityTotal,
    brands,
    perSheetBenchmark,
    totalBenchmark: compareToBenchmark("TOTAL", TOTAL_BENCHMARK, {
      leadRows: legacyRowMetrics ? legacyRowMetrics.total.rawLeadRows : null,
      contactedRows: legacyRowMetrics ? legacyRowMetrics.total.contactedRows : null,
      repliedRows: legacyRowMetrics ? legacyRowMetrics.total.repliedRows : null,
      availableRows: legacyRowMetrics ? legacyRowMetrics.total.availableRows : null,
    }),
    benchmarkNote: BENCHMARK_CAPTURED_LABEL,
    disputedBenchmarks: DISPUTED_AVAILABLE_ROWS,
    deltaExplanations: DELTA_EXPLANATIONS,
    dedupe: {
      uniqueNormalizedEmails: transform && reportable ? transform.uniqueNormalizedEmails : null,
      duplicateRowCount: transform && reportable ? transform.duplicateRowCount : null,
      reviewItemCount: transform && reportable ? transform.dedupeReview.length : null,
      // Capped: the review list can be long and the API response should stay
      // usable. The full list belongs in a dedicated review screen.
      reviewItems: transform && reportable ? transform.dedupeReview.slice(0, 100) : null,
    },
    loadFailures: failures,
    warnings,
  };
}
