/**
 * Import-run snapshot resolution.
 *
 * Every production figure must come from exactly ONE import run whose status is
 * COMPLETED. This module is the single place that decides which run that is, so
 * no caller can accidentally report a partial or failed read.
 */

import type { ImportRun, ImportRunId } from "@/server/domain";
import { ImportRunNotReportableError } from "@/server/repositories/types";
import type { ImportRunRepository } from "@/server/repositories/types";

export type SnapshotResolution =
  | { readonly ok: true; readonly run: ImportRun }
  | {
      readonly ok: false;
      readonly reason: "NO_COMPLETED_RUN" | "NOT_FOUND";
      readonly detail: string;
    };

/**
 * Pick the run to report from.
 *
 * With no explicit id, the latest COMPLETED run is used. An explicit id that is
 * RUNNING or FAILED is a hard error rather than a silent fallback: falling back
 * would answer a different question than the caller asked.
 *
 * @throws ImportRunNotReportableError when an explicitly requested run is not COMPLETED.
 */
export function resolveMetricsSnapshot(
  runs: ImportRunRepository,
  importRunId?: ImportRunId,
): SnapshotResolution {
  if (importRunId) {
    const run = runs.findById(importRunId);
    if (!run) {
      return {
        ok: false,
        reason: "NOT_FOUND",
        detail: `Import run ${importRunId} does not exist.`,
      };
    }
    if (run.status !== "COMPLETED") {
      throw new ImportRunNotReportableError(run.id, run.status);
    }
    return { ok: true, run };
  }

  const latest = runs.latestCompleted();
  if (!latest) {
    return {
      ok: false,
      reason: "NO_COMPLETED_RUN",
      detail:
        "No COMPLETED import run exists, so there is no snapshot to report. " +
        "A RUNNING or FAILED run is never used as a fallback.",
    };
  }
  return { ok: true, run: latest };
}

/** True only for a run that may appear in production figures. */
export function isReportableRun(run: ImportRun | null | undefined): boolean {
  return run?.status === "COMPLETED";
}
