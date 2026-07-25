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
 */

import { BRANDS, getPerson, personDisplayName } from "@/server/config/brands";
import {
  LEGACY_LEAD_SHEETS,
  LEGACY_SPREADSHEET_NAME,
} from "@/server/config/legacy-sheets";
import { getMailboxConfigReport, type MailboxConfigReport } from "@/server/config/mailboxes";
import type { BrandId } from "@/server/domain";
import {
  BRAND_BENCHMARKS,
  BENCHMARK_CAPTURED_LABEL,
  compareToBenchmark,
  DELTA_EXPLANATIONS,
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
  type LegacyRowMetricsReport,
} from "@/server/metrics/legacy-row-metrics";
import type { UnitOfWork } from "@/server/repositories/types";
import { checkSheetsAccess, type SheetsAccessReport } from "@/server/sheets/access-check";
import { buildHeaderMap } from "@/server/sheets/header-map";
import {
  GoogleSheetsReadOnlyClient,
  type SheetsReadOnlyTransport,
} from "@/server/sheets/read-only-client";
import {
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

export interface BrandReport {
  readonly brandId: BrandId;
  readonly displayName: string;
  readonly outreachStartedOn: string | null;
  readonly hasLeadSheet: boolean;
  readonly hasMailbox: boolean;
  readonly owners: readonly string[];
  readonly legacyRows: LegacyRowMetricsReport["perBrand"][BrandId] | null;
  readonly domain: DomainMetrics | null;
  readonly benchmark: BenchmarkComparison;
}

export interface DashboardMetricsReport {
  readonly generatedAt: string;
  readonly spreadsheet: { readonly id: string; readonly name: string };
  readonly sheetsAccess: SheetsAccessReport;
  readonly mailboxes: MailboxConfigReport;
  /** Null when the source could not be read at all. */
  readonly legacyRowMetrics: LegacyRowMetricsReport | null;
  readonly domainMetricsTotal: DomainMetrics | null;
  readonly brands: readonly BrandReport[];
  readonly perSheetBenchmark: readonly BenchmarkComparison[];
  readonly totalBenchmark: BenchmarkComparison;
  readonly benchmarkNote: string;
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
}

/**
 * Load every mapped lead sheet through the read-only transport.
 * `Templates` is never requested — it is not a lead sheet.
 */
async function loadSheetInputs(
  transport: SheetsReadOnlyTransport,
  spreadsheetId: string,
  fetchedAt: string,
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

  const sheetsAccess = await checkSheetsAccess(transport);
  const mailboxes = getMailboxConfigReport();

  const warnings: string[] = [];
  let failures: SheetLoadFailure[] = [];
  let inputs: readonly SheetInput[] = options.sheetInputs ?? [];

  if (!options.sheetInputs) {
    if (sheetsAccess.status === "VERIFIED") {
      const loaded = await loadSheetInputs(
        transport,
        sheetsAccess.spreadsheetId,
        generatedAt,
      );
      inputs = loaded.inputs;
      failures = loaded.failures;
      warnings.push(...loaded.warnings);
    } else {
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

  const hasSource = inputs.length > 0;
  const transform: TransformOutput | null = hasSource ? transformSheets(inputs) : null;
  const legacyRowMetrics = transform ? computeLegacyRowMetrics(transform) : null;
  const domainMetricsTotal = transform
    ? computeDomainMetrics({ transform, work: options.work ?? null })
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
    const domain = transform
      ? computeDomainMetrics({ transform, work: options.work ?? null, brandId: brand.id })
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
      benchmark: compareToBenchmark(brand.displayName, BRAND_BENCHMARKS[brand.id], {
        leadRows: legacyRows ? legacyRows.leadRows : null,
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
      leadRows: actual ? actual.metrics.leadRows : null,
      contactedRows: actual ? actual.metrics.contactedRows : null,
      repliedRows: actual ? actual.metrics.repliedRows : null,
      availableRows: actual ? actual.metrics.availableRows : null,
    });
  });

  return {
    generatedAt,
    spreadsheet: { id: sheetsAccess.spreadsheetId, name: LEGACY_SPREADSHEET_NAME },
    sheetsAccess,
    mailboxes,
    legacyRowMetrics,
    domainMetricsTotal,
    brands,
    perSheetBenchmark,
    totalBenchmark: compareToBenchmark("TOTAL", TOTAL_BENCHMARK, {
      leadRows: legacyRowMetrics ? legacyRowMetrics.total.leadRows : null,
      contactedRows: legacyRowMetrics ? legacyRowMetrics.total.contactedRows : null,
      repliedRows: legacyRowMetrics ? legacyRowMetrics.total.repliedRows : null,
      availableRows: legacyRowMetrics ? legacyRowMetrics.total.availableRows : null,
    }),
    benchmarkNote: BENCHMARK_CAPTURED_LABEL,
    deltaExplanations: DELTA_EXPLANATIONS,
    dedupe: {
      uniqueNormalizedEmails: transform ? transform.uniqueNormalizedEmails : null,
      duplicateRowCount: transform ? transform.duplicateRowCount : null,
      reviewItemCount: transform ? transform.dedupeReview.length : null,
      // Capped: the review list can be long and the API response should stay
      // usable. The full list belongs in a dedicated review screen.
      reviewItems: transform ? transform.dedupeReview.slice(0, 100) : null,
    },
    loadFailures: failures,
    warnings,
  };
}
