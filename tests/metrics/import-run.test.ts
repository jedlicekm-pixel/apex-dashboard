/**
 * Phase 1.1 tests for the ImportRun snapshot boundary and for the corrected
 * availability funnel.
 */

import { describe, expect, it } from "vitest";

import { EMPTY_IMPORT_RUN_COUNTS, type ImportRun } from "@/server/domain";
import { BRAND_BENCHMARKS, TOTAL_BENCHMARK } from "@/server/metrics/benchmark";
import { computeLegacyRowMetrics } from "@/server/metrics/legacy-row-metrics";
import { resolveMetricsSnapshot } from "@/server/metrics/snapshot";
import { buildDashboardMetricsReport } from "@/server/metrics/service";
import { createInMemoryUnitOfWork } from "@/server/repositories/in-memory";
import { ImportRunNotReportableError } from "@/server/repositories/types";
import type { SheetsReadOnlyTransport } from "@/server/sheets/read-only-client";
import {
  MixedSheetInputError,
  TRANSFORM_RULES_VERSION,
  transformSheets,
} from "@/server/transform/pipeline";
import { makeSheetInput, standardSheetInputs } from "../fixtures/legacy-sheets";

const NOW = "2026-07-26T00:00:00.000Z";

/** Transport that behaves as if credentials were absent. */
const unavailableTransport: SheetsReadOnlyTransport = {
  getSpreadsheetMetadata: async () => ({
    ok: false,
    error: { kind: "MISSING_CREDENTIALS", detail: "not configured in tests" },
  }),
  getSheetValues: async () => ({
    ok: false,
    error: { kind: "MISSING_CREDENTIALS", detail: "not configured in tests" },
  }),
};

function startRun(id: string, startedAt: string): Omit<ImportRun, "status" | "completedAt" | "error"> {
  return {
    id,
    startedAt,
    spreadsheetId: "sheet-id",
    transformRulesVersion: TRANSFORM_RULES_VERSION,
    counts: EMPTY_IMPORT_RUN_COUNTS,
  };
}

describe("5. two imports are never mixed into one metric", () => {
  it("rejects a transform whose inputs come from two runs", () => {
    const mixed = [
      ...standardSheetInputs("run-a").slice(0, 1),
      ...standardSheetInputs("run-b").slice(1),
    ];
    expect(() => transformSheets(mixed)).toThrow(MixedSheetInputError);
  });

  it("rejects metrics over lineage rows that span two runs", () => {
    const a = transformSheets(standardSheetInputs("run-a"));
    const b = transformSheets(standardSheetInputs("run-b"));
    // Hand-stitch two snapshots together — exactly what must never be reported.
    const stitched = { ...a, sheets: [...a.sheets, ...b.sheets] };
    expect(() => computeLegacyRowMetrics(stitched)).toThrow(MixedSheetInputError);
  });

  it("keeps each run's figures independent", () => {
    const a = computeLegacyRowMetrics(transformSheets(standardSheetInputs("run-a")));
    const b = computeLegacyRowMetrics(
      transformSheets([
        makeSheetInput({
          sheetName: "MIKESKA FIRMY LEADY",
          brandId: "effitex",
          ownerId: "mikeska",
          headerRow: ["Name", "Email", "First Email SENT?", "Lead Status"],
          rows: [["Alza", "info@alza.cz", "", ""]],
          importRunId: "run-b",
        }),
      ]),
    );
    expect(a.importRunId).toBe("run-a");
    expect(b.importRunId).toBe("run-b");
    expect(a.total.rawLeadRows).toBe(10);
    expect(b.total.rawLeadRows).toBe(1);
  });
});

describe("6. the latest successful ImportRun is the default snapshot", () => {
  it("picks the most recently completed run", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("run-1", "2026-07-24T00:00:00.000Z"));
    work.importRuns.complete("run-1", EMPTY_IMPORT_RUN_COUNTS, "2026-07-24T00:10:00.000Z");
    work.importRuns.start(startRun("run-2", "2026-07-25T00:00:00.000Z"));
    work.importRuns.complete("run-2", EMPTY_IMPORT_RUN_COUNTS, "2026-07-25T00:10:00.000Z");

    const resolved = resolveMetricsSnapshot(work.importRuns);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.run.id).toBe("run-2");
  });

  it("ignores a newer run that has not completed", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("done", "2026-07-24T00:00:00.000Z"));
    work.importRuns.complete("done", EMPTY_IMPORT_RUN_COUNTS, "2026-07-24T00:10:00.000Z");
    work.importRuns.start(startRun("in-flight", "2026-07-26T00:00:00.000Z"));

    const resolved = resolveMetricsSnapshot(work.importRuns);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.run.id).toBe("done");
  });

  it("records the transform rules version on the run", () => {
    const work = createInMemoryUnitOfWork();
    const run = work.importRuns.start(startRun("run-1", NOW));
    expect(run.transformRulesVersion).toBe(TRANSFORM_RULES_VERSION);
    expect(run.status).toBe("RUNNING");
    expect(run.completedAt).toBeNull();
  });
});

describe("7. a failed or in-flight run never appears in production metrics", () => {
  it("returns NO_COMPLETED_RUN when only a failed run exists", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("bad", NOW));
    work.importRuns.fail("bad", "quota exceeded", NOW);

    const resolved = resolveMetricsSnapshot(work.importRuns);
    expect(resolved.ok).toBe(false);
    if (resolved.ok) return;
    expect(resolved.reason).toBe("NO_COMPLETED_RUN");
    expect(resolved.detail).toContain("never used as a fallback");
  });

  it("returns NO_COMPLETED_RUN when only a running run exists", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("live", NOW));
    const resolved = resolveMetricsSnapshot(work.importRuns);
    expect(resolved.ok).toBe(false);
  });

  it("throws when a non-completed run is explicitly requested", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("bad", NOW));
    work.importRuns.fail("bad", "boom", NOW);
    expect(() => resolveMetricsSnapshot(work.importRuns, "bad")).toThrow(
      ImportRunNotReportableError,
    );
  });

  it("refuses to rewrite a run that already finished", () => {
    const work = createInMemoryUnitOfWork();
    work.importRuns.start(startRun("run-1", NOW));
    work.importRuns.complete("run-1", EMPTY_IMPORT_RUN_COUNTS, NOW);
    expect(() => work.importRuns.complete("run-1", EMPTY_IMPORT_RUN_COUNTS, NOW)).toThrow();
  });

  it("marks the run FAILED and reports no figures when the source is unreadable", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => NOW,
      importRunId: "run-unreadable",
    });
    expect(report.importRun.status).toBe("FAILED");
    expect(report.importRun.error).toBeTruthy();
    expect(report.snapshot.usable).toBe(false);
    expect(report.snapshot.importRunId).toBeNull();
    expect(report.legacyRowMetrics).toBeNull();
    expect(report.domainMetricsTotal).toBeNull();
    expect(report.availabilityTotal).toBeNull();
  });

  it("marks the run COMPLETED and reports figures when fixtures are supplied", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      sheetInputs: standardSheetInputs("run-ok"),
      now: () => NOW,
    });
    expect(report.importRun.status).toBe("COMPLETED");
    expect(report.importRun.id).toBe("run-ok");
    expect(report.importRun.counts.fetchedRows).toBe(11);
    expect(report.snapshot.usable).toBe(true);
    expect(report.legacyRowMetrics?.importRunId).toBe("run-ok");
  });
});

describe("8. a reply is never subtracted from availability twice", () => {
  const header = ["Name", "Email", "First Email SENT?", "Lead Status"];

  function metricsFor(rows: string[][]) {
    return computeLegacyRowMetrics(
      transformSheets([
        makeSheetInput({
          sheetName: "AVAILABILITY",
          brandId: "effitex",
          ownerId: "mikeska",
          headerRow: header,
          rows,
        }),
      ]),
    ).total;
  }

  it("keeps uncontacted = rawLeadRows − contacted, with replies excluded from the sum", () => {
    const m = metricsFor([
      ["X", "x@x.cz", "SENT", "ANSWERED_FIRST"],
      ["Y", "y@y.cz", "", ""],
    ]);
    expect(m.rawLeadRows).toBe(2);
    expect(m.contactedRows).toBe(1);
    expect(m.repliedRows).toBe(1);
    expect(m.uncontactedRows).toBe(m.rawLeadRows - m.contactedRows);
    expect(m.uncontactedRows).toBe(1);
  });

  it("gives the same availability whether or not the contacted lead replied", () => {
    const withReply = metricsFor([
      ["X", "x@x.cz", "SENT", "ANSWERED_FIRST"],
      ["Y", "y@y.cz", "", ""],
    ]);
    const withoutReply = metricsFor([
      ["X", "x@x.cz", "SENT", ""],
      ["Y", "y@y.cz", "", ""],
    ]);
    expect(withReply.repliedRows).toBe(1);
    expect(withoutReply.repliedRows).toBe(0);
    // The reply changes nothing about availability — it was already contacted.
    expect(withReply.availableRows).toBe(withoutReply.availableRows);
    expect(withReply.availableRows).toBe(1);
  });

  it("only counts exclusions among the uncontacted, so no row is removed twice", () => {
    const m = metricsFor([
      // Contacted AND excluded: counted once, as contacted.
      ["X", "x@x.cz", "SENT", "DO_NOT_SEND"],
      // Uncontacted and excluded: counted as blocked.
      ["Y", "y@y.cz", "", "DO_NOT_SEND"],
      ["Z", "z@z.cz", "", ""],
    ]);
    expect(m.rawLeadRows).toBe(3);
    expect(m.contactedRows).toBe(1);
    expect(m.uncontactedRows).toBe(2);
    expect(m.blockedRows).toBe(1);
    expect(m.availableRows).toBe(m.uncontactedRows - m.invalidRows - m.blockedRows);
    expect(m.availableRows).toBe(1);
  });

  it("exposes the funnel steps that compose availability", () => {
    const m = metricsFor([
      ["A", "a@a.cz", "SENT", ""],
      ["B", "b@b.cz", "", "INVALID_LEAD"],
      ["C", "c@c.cz", "", "DO_NOT_CONTACT"],
      ["D", "d@d.cz", "", ""],
    ]);
    expect(m).toMatchObject({
      rawLeadRows: 4,
      contactedRows: 1,
      uncontactedRows: 3,
      invalidRows: 1,
      blockedRows: 1,
      availableRows: 1,
    });
  });
});

describe("9. the benchmark is never a production fallback", () => {
  it("removed the disputed availability figures from the authoritative set", () => {
    expect(BRAND_BENCHMARKS.effitex.availableRows).toBeNull();
    expect(BRAND_BENCHMARKS.replion.availableRows).toBeNull();
    expect(TOTAL_BENCHMARK.availableRows).toBeNull();
  });

  it("keeps the disputed 2 014 only as documentation, with a reason", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => NOW,
    });
    expect(report.disputedBenchmarks.effitex?.supplied).toBe(2014);
    expect(report.disputedBenchmarks.effitex?.reason).toContain("2 036");
  });

  it("returns null actuals instead of benchmark values when nothing was read", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => NOW,
    });
    for (const comparison of [report.totalBenchmark, ...report.perSheetBenchmark]) {
      expect(comparison.leadRows.actual).toBeNull();
      expect(comparison.contactedRows.actual).toBeNull();
      expect(comparison.repliedRows.actual).toBeNull();
      expect(comparison.leadRows.matches).toBeNull();
    }
    const effitex = report.brands.find((b) => b.brandId === "effitex");
    expect(effitex?.legacyRows).toBeNull();
    expect(effitex?.availability).toBeNull();
  });

  it("never lets a benchmark number leak into an actual figure", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => NOW,
    });
    // 2247 / 211 / 26 are benchmark-only values; none may appear as an actual.
    const actuals = [report.totalBenchmark, ...report.perSheetBenchmark].flatMap((c) => [
      c.leadRows.actual,
      c.contactedRows.actual,
      c.repliedRows.actual,
      c.availableRows.actual,
    ]);
    expect(actuals.every((v) => v === null)).toBe(true);
  });
});
