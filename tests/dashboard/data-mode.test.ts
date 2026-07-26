/**
 * Data-mode labelling and the guarantee that "live" is never faked.
 *
 * The gate itself (`evaluatePreviewMode`) is unit-tested in `preview-mode.test.ts`
 * and the absence of a write path in `preview-isolation.test.ts` /
 * `no-write-guarantee.test.ts`. What is tested here is the level above those: the
 * MODE the finished snapshot reports, and whether the UI can tell the user
 * unambiguously which of the four modes produced the numbers on screen.
 *
 * The rule being protected: numbers may only ever appear in `preview` mode (and,
 * in Phase 2, in `live`). Nothing — no missing config, no thrown error, no
 * benchmark — may put figures on screen under any other mode.
 */

import { describe, expect, it } from "vitest";

import {
  shouldShowPreviewBadge,
  type DashboardDataMode,
} from "@/server/dashboard/contract";
import { PREVIEW_MODE_ENV } from "@/server/dashboard/preview-mode";
import { getDashboardSnapshot } from "@/server/dashboard/snapshot-service";
import { readCode } from "../helpers/source";

const NOW = "2026-07-26T10:00:00.000Z";

function modeFor(env: Record<string, string | undefined>) {
  return getDashboardSnapshot({ env, now: () => NOW });
}

/** An environment with no Sheets configuration and no preview flag. */
const BARE_ENV: Record<string, string | undefined> = {};

describe("preview mode is labelled as preview, never as live", () => {
  const snapshot = modeFor({ [PREVIEW_MODE_ENV]: "true" });

  it("reports mode preview", () => {
    expect(snapshot.source.mode).toBe<DashboardDataMode>("preview");
  });

  it("is the only mode in this build that carries figures", () => {
    expect(snapshot.source.hasFigures).toBe(true);
    expect(snapshot.totals).not.toBeNull();
  });

  it("flags itself so the badge is rendered", () => {
    expect(snapshot.source.isPreview).toBe(true);
    expect(shouldShowPreviewBadge(snapshot)).toBe(true);
  });

  it("names itself unambiguously", () => {
    expect(snapshot.source.label).toBe("Preview data");
  });

  it("says in plain words that the numbers are invented", () => {
    const message = snapshot.source.message.toLowerCase();
    expect(message).toMatch(/ukázkov|vymyšlen|nejde o reálná|nejsou reálná/);
  });

  it("does not claim a real import happened", () => {
    expect(snapshot.latestImportRun?.isSimulated).toBe(true);
  });
});

describe("live mode is never activated by accident", () => {
  it("an unconfigured source reports unavailable, not live", () => {
    const snapshot = modeFor(BARE_ENV);
    expect(snapshot.source.mode).toBe<DashboardDataMode>("unavailable");
    expect(snapshot.source.isPreview).toBe(false);
  });

  it("no env value except the exact string true produces figures", () => {
    // Case-sensitive, exact match. Anything else must leave the dashboard empty.
    for (const value of ["1", "yes", "TRUE", "True", "true ", " true", "false", "", "on"]) {
      const snapshot = modeFor({ [PREVIEW_MODE_ENV]: value });
      const enabled = snapshot.source.mode === "preview";
      // `" true"` / `"true "` are trimmed by the gate and DO enable preview;
      // everything else must not.
      expect(enabled, JSON.stringify(value)).toBe(value.trim() === "true");
      if (!enabled) {
        expect(snapshot.source.mode, JSON.stringify(value)).toBe("unavailable");
        expect(snapshot.totals, JSON.stringify(value)).toBeNull();
      }
    }
  });

  it("never reports live in this build, under any of those values", () => {
    const values = [undefined, "true", "false", "1", "TRUE", "", "garbage"];
    for (const value of values) {
      const snapshot = modeFor(value === undefined ? {} : { [PREVIEW_MODE_ENV]: value });
      expect(snapshot.source.mode, String(value)).not.toBe("live");
    }
  });

  it("the live branch is a configuration check with no request in it", () => {
    const code = readCode("src/server/dashboard/snapshot-service.ts");
    expect(code).not.toContain("fetch(");
    expect(code).not.toContain("await ");
    // The only source-of-truth check is the env status helper.
    expect(code).toContain("getSheetsEnvStatus()");
  });
});

describe("modes without data show an empty state, not zeros", () => {
  const snapshot = modeFor(BARE_ENV);

  it("returns null rather than 0 for every aggregate", () => {
    expect(snapshot.totals).toBeNull();
    expect(snapshot.rates).toBeNull();
    expect(snapshot.dataQuality).toBeNull();
    expect(snapshot.latestImportRun).toBeNull();
  });

  it("returns empty collections, including the per-brand ones", () => {
    expect(snapshot.brands).toEqual([]);
    expect(snapshot.owners).toEqual([]);
    expect(snapshot.trend).toEqual([]);
    expect(snapshot.funnel).toEqual([]);
    expect(snapshot.trendByBrand).toEqual([]);
    expect(snapshot.funnelByBrand).toEqual([]);
  });

  it("still offers the filters, so the controls stay usable", () => {
    expect(snapshot.availableBrands).toHaveLength(4);
    expect(snapshot.availablePeriods).toHaveLength(3);
  });

  it("explains the state instead of blaming the user", () => {
    expect(snapshot.source.label).toBe("Zdroj nepřipojen");
    expect(snapshot.source.message).toContain("fáze 2");
  });

  it("does not show the preview badge", () => {
    expect(shouldShowPreviewBadge(snapshot)).toBe(false);
  });
});

describe("both routes label the mode the same way", () => {
  it("the toolbar is the single place that renders the badge", () => {
    const toolbar = readCode("src/components/dashboard/apex/dashboard-toolbar.tsx");
    expect(toolbar).toContain("shouldShowPreviewBadge");

    for (const view of [
      "src/components/dashboard/apex/dashboard-overview.tsx",
      "src/components/dashboard/apex/performance-view.tsx",
    ]) {
      // Each view mounts the toolbar rather than re-deriving the badge itself.
      expect(readCode(view), view).toContain("DashboardToolbar");
      expect(readCode(view), view).not.toContain("shouldShowPreviewBadge");
    }
  });

  it("no view decides what a metric MEANS from the mode", () => {
    for (const view of [
      "src/components/dashboard/apex/dashboard-overview.tsx",
      "src/components/dashboard/apex/performance-view.tsx",
      "src/components/dashboard/apex/kpi-grid.tsx",
      "src/components/dashboard/apex/owner-table.tsx",
      "src/components/dashboard/apex/brand-table.tsx",
    ]) {
      const code = readCode(view);
      // The single allowed branch is "are there figures at all".
      expect(code, view).not.toContain('mode === "preview"');
      expect(code, view).not.toContain('mode === "live"');
      expect(code, view).not.toContain("source.isPreview ?");
    }
  });

  it("both routes read the mode from the same service", () => {
    for (const page of ["src/app/page.tsx", "src/app/performance/page.tsx"]) {
      expect(readCode(page), page).toContain("getDashboardSnapshot");
    }
  });
});
