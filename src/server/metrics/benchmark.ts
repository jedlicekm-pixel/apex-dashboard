/**
 * Row-level BENCHMARK figures supplied by the business.
 *
 * These are a verification sample, NOT a production result and NOT a target.
 * Nothing in the system may return these numbers as if they were measured, and
 * the implementation must never be bent to reproduce them: if the live
 * spreadsheet now disagrees, the live figure is reported and the difference is
 * shown with a likely cause.
 *
 * `null` for `availableRows` means the business did not supply that figure at
 * sheet level (it was only given per brand), so nothing is asserted.
 */

import type { BrandId } from "@/server/domain";

export interface BenchmarkFigures {
  readonly leadRows: number;
  readonly contactedRows: number;
  readonly repliedRows: number;
  readonly availableRows: number | null;
  /** Clients recorded in the source. Zero by definition — see docs. */
  readonly recordedClients: 0;
}

export interface SheetBenchmark extends BenchmarkFigures {
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: string;
}

/** As of the sample the business provided with the Phase 1 brief. */
export const BENCHMARK_CAPTURED_LABEL = "row-level sample supplied with the Phase 1 brief";

export const SHEET_BENCHMARKS: readonly SheetBenchmark[] = [
  {
    sheetName: "RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!",
    brandId: "replion",
    ownerId: "richtr",
    leadRows: 100,
    contactedRows: 15,
    repliedRows: 4,
    availableRows: 85,
    recordedClients: 0,
  },
  {
    sheetName: "VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!",
    brandId: "effitex",
    ownerId: "verner",
    leadRows: 501,
    contactedRows: 56,
    repliedRows: 8,
    availableRows: null,
    recordedClients: 0,
  },
  {
    sheetName: "MIKESKA FIRMY LEADY",
    brandId: "effitex",
    ownerId: "mikeska",
    leadRows: 499,
    contactedRows: 46,
    repliedRows: 6,
    availableRows: null,
    recordedClients: 0,
  },
  {
    sheetName: "TOMASEK FIRMY LEADY",
    brandId: "effitex",
    ownerId: "tomasek",
    leadRows: 500,
    contactedRows: 64,
    repliedRows: 6,
    availableRows: null,
    recordedClients: 0,
  },
  {
    sheetName: "!! VONDRACEK FIRMY LEADY",
    brandId: "effitex",
    ownerId: "vondracek",
    leadRows: 122,
    contactedRows: 15,
    repliedRows: 1,
    availableRows: null,
    recordedClients: 0,
  },
  {
    sheetName: "!! PROCHAZKA FIRMY LEADY",
    brandId: "effitex",
    ownerId: "prochazka",
    leadRows: 286,
    contactedRows: 15,
    repliedRows: 1,
    availableRows: null,
    recordedClients: 0,
  },
  {
    sheetName: "!! BARTAK FIRMY LEADYY",
    brandId: "effitex",
    ownerId: "bartak",
    leadRows: 339,
    contactedRows: 15,
    repliedRows: 0,
    availableRows: null,
    recordedClients: 0,
  },
];

export const BRAND_BENCHMARKS: Readonly<Record<BrandId, BenchmarkFigures>> = {
  effitex: {
    leadRows: 2247,
    contactedRows: 211,
    repliedRows: 22,
    availableRows: 2014,
    recordedClients: 0,
  },
  replion: {
    leadRows: 100,
    contactedRows: 15,
    repliedRows: 4,
    availableRows: 85,
    recordedClients: 0,
  },
  // Eniq and Speekly have no lead sheet and no outreach mailbox yet. These
  // zeros mean "not started", not "measured zero".
  eniq: { leadRows: 0, contactedRows: 0, repliedRows: 0, availableRows: 0, recordedClients: 0 },
  speekly: { leadRows: 0, contactedRows: 0, repliedRows: 0, availableRows: 0, recordedClients: 0 },
};

export const TOTAL_BENCHMARK: BenchmarkFigures = {
  leadRows: 2347,
  contactedRows: 226,
  repliedRows: 26,
  availableRows: 2099,
  recordedClients: 0,
};

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

export interface BenchmarkDelta {
  readonly benchmark: number | null;
  readonly actual: number | null;
  /** actual − benchmark. `null` when either side is unknown. */
  readonly delta: number | null;
  readonly matches: boolean | null;
}

function compare(benchmark: number | null, actual: number | null): BenchmarkDelta {
  if (benchmark === null || actual === null) {
    return { benchmark, actual, delta: null, matches: null };
  }
  return {
    benchmark,
    actual,
    delta: actual - benchmark,
    matches: actual === benchmark,
  };
}

export interface BenchmarkComparison {
  readonly label: string;
  readonly leadRows: BenchmarkDelta;
  readonly contactedRows: BenchmarkDelta;
  readonly repliedRows: BenchmarkDelta;
  readonly availableRows: BenchmarkDelta;
}

export interface ActualFigures {
  readonly leadRows: number | null;
  readonly contactedRows: number | null;
  readonly repliedRows: number | null;
  readonly availableRows: number | null;
}

export function compareToBenchmark(
  label: string,
  benchmark: BenchmarkFigures,
  actual: ActualFigures,
): BenchmarkComparison {
  return {
    label,
    leadRows: compare(benchmark.leadRows, actual.leadRows),
    contactedRows: compare(benchmark.contactedRows, actual.contactedRows),
    repliedRows: compare(benchmark.repliedRows, actual.repliedRows),
    availableRows: compare(benchmark.availableRows, actual.availableRows),
  };
}

/**
 * Plausible explanations for a non-zero delta, so a reader is not left
 * guessing. Ordered from most to least likely.
 */
export const DELTA_EXPLANATIONS: readonly string[] = [
  "the spreadsheet changed after the benchmark sample was taken (rows added, sent flags updated, statuses edited)",
  "rows were added to or removed from a sheet, shifting the lead-row count",
  "a `First Email SENT?` cell holds a value that is not an exact `SENT` match — such rows are reported as warnings",
  "a `Lead Status` value is outside the known vocabulary and is therefore counted as neither replied nor excluded",
  "the benchmark `availableRows` figure may have been computed with a slightly different exclusion set than lead-rows minus contacted minus excluded",
];
