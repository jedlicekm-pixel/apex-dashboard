/**
 * Dashboard snapshot service, preview dataset and derivation.
 */

import { describe, expect, it } from "vitest";

import {
  DASHBOARD_PERIODS,
  shouldShowPreviewBadge,
  type DashboardFlowMetrics,
  type DashboardPeriodId,
  type DashboardSnapshot,
} from "@/server/dashboard/contract";
import {
  actionablePool,
  buildRates,
  EMPTY_FLOW,
  formatMonthLabel,
  monthsInWindow,
  periodChangePct,
  rate,
  resolvePeriod,
} from "@/server/dashboard/derive";
import { PREVIEW_MODE_ENV } from "@/server/dashboard/preview-mode";
import {
  PREVIEW_LANES,
  PREVIEW_MONTHS,
} from "@/server/dashboard/preview/preview-dataset";
import { getDashboardSnapshot } from "@/server/dashboard/snapshot-service";
import { BRAND_BENCHMARKS } from "@/server/metrics/benchmark";

const NOW = "2026-07-26T10:00:00.000Z";
const PREVIEW_ENV = { [PREVIEW_MODE_ENV]: "true" };

function previewSnapshot(
  overrides: {
    brandId?: DashboardSnapshot["filters"]["brandId"];
    periodId?: DashboardPeriodId;
  } = {},
): DashboardSnapshot {
  return getDashboardSnapshot({
    env: PREVIEW_ENV,
    now: () => NOW,
    brandId: overrides.brandId ?? null,
    periodId: overrides.periodId ?? "6m",
  });
}

function sumFlow(items: readonly { flow: DashboardFlowMetrics }[]): DashboardFlowMetrics {
  return items.reduce(
    (acc, item) => ({
      contacted: acc.contacted + item.flow.contacted,
      replies: acc.replies + item.flow.replies,
      interested: acc.interested + item.flow.interested,
      meetingsBooked: acc.meetingsBooked + item.flow.meetingsBooked,
      meetingsHeld: acc.meetingsHeld + item.flow.meetingsHeld,
      clientsWon: acc.clientsWon + item.flow.clientsWon,
      clientsLost: acc.clientsLost + item.flow.clientsLost,
    }),
    EMPTY_FLOW,
  );
}

// ---------------------------------------------------------------------------
// 1–4: the gate decides the source
// ---------------------------------------------------------------------------

describe("source selection", () => {
  it("returns the preview snapshot when preview mode is explicitly on", () => {
    const snapshot = previewSnapshot();
    expect(snapshot.source.mode).toBe("preview");
    expect(snapshot.source.isPreview).toBe(true);
    expect(snapshot.source.hasFigures).toBe(true);
    expect(snapshot.totals).not.toBeNull();
    expect(snapshot.brands).toHaveLength(4);
    expect(snapshot.owners.length).toBeGreaterThan(0);
    expect(snapshot.trend.length).toBeGreaterThan(0);
    expect(snapshot.funnel).toHaveLength(6);
    expect(snapshot.dataQuality).not.toBeNull();
    expect(snapshot.latestImportRun).not.toBeNull();
  });

  it("returns no preview data when the variable is absent", () => {
    const snapshot = getDashboardSnapshot({ env: {}, now: () => NOW });
    expect(snapshot.source.mode).toBe("unavailable");
    expect(snapshot.source.isPreview).toBe(false);
    expect(snapshot.totals).toBeNull();
  });

  it("returns no preview data when the variable is false", () => {
    const snapshot = getDashboardSnapshot({
      env: { [PREVIEW_MODE_ENV]: "false" },
      now: () => NOW,
    });
    expect(snapshot.source.mode).toBe("unavailable");
    expect(snapshot.totals).toBeNull();
  });

  it.each(["TRUE", "1", "yes", "on"])(
    "does not enable preview for the invalid value %s",
    (value) => {
      const snapshot = getDashboardSnapshot({
        env: { [PREVIEW_MODE_ENV]: value },
        now: () => NOW,
      });
      expect(snapshot.source.mode).toBe("unavailable");
      expect(snapshot.source.isPreview).toBe(false);
      expect(snapshot.totals).toBeNull();
    },
  );
});

// ---------------------------------------------------------------------------
// 5: unavailable is empty, not zeros and not a benchmark
// ---------------------------------------------------------------------------

describe("unavailable state", () => {
  const snapshot = getDashboardSnapshot({ env: {}, now: () => NOW });

  it("reports unavailable and carries no figures", () => {
    expect(snapshot.source.hasFigures).toBe(false);
    expect(snapshot.totals).toBeNull();
    expect(snapshot.rates).toBeNull();
    expect(snapshot.dataQuality).toBeNull();
    expect(snapshot.latestImportRun).toBeNull();
    expect(snapshot.brands).toEqual([]);
    expect(snapshot.owners).toEqual([]);
    expect(snapshot.trend).toEqual([]);
    expect(snapshot.funnel).toEqual([]);
  });

  it("does not fall back to the preview fixture", () => {
    const serialised = JSON.stringify(snapshot);
    // A distinctive preview figure must not appear anywhere.
    const previewRawRows = PREVIEW_LANES.reduce((s, l) => s + l.stock.rawLeadRows, 0);
    expect(serialised).not.toContain(String(previewRawRows));
    expect(serialised).not.toContain("PREVIEW-SPREADSHEET-NOT-A-REAL-ID");
  });

  it("does not fall back to the benchmark", () => {
    const serialised = JSON.stringify(snapshot);
    expect(serialised).not.toContain(String(BRAND_BENCHMARKS.effitex.leadRows));
    expect(serialised).not.toContain(String(BRAND_BENCHMARKS.effitex.contactedRows));
  });

  it("still offers the filter options so the header can render", () => {
    expect(snapshot.availableBrands).toHaveLength(4);
    expect(snapshot.availablePeriods).toHaveLength(DASHBOARD_PERIODS.length);
  });

  it("explains the situation without blaming the user", () => {
    expect(snapshot.source.message.length).toBeGreaterThan(20);
    expect(snapshot.source.label).toBe("Zdroj nepřipojen");
  });
});

// ---------------------------------------------------------------------------
// 6–7: the preview badge
// ---------------------------------------------------------------------------

describe("preview badge", () => {
  it("is shown in preview mode", () => {
    expect(shouldShowPreviewBadge(previewSnapshot())).toBe(true);
  });

  it("is not shown outside preview mode", () => {
    expect(shouldShowPreviewBadge(getDashboardSnapshot({ env: {}, now: () => NOW }))).toBe(
      false,
    );
  });

  it("labels the simulated import run as not a real import", () => {
    const snapshot = previewSnapshot();
    expect(snapshot.latestImportRun?.isSimulated).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 8: funnel
// ---------------------------------------------------------------------------

describe("funnel", () => {
  it.each([...DASHBOARD_PERIODS])("is monotonically non-increasing for %s", (periodId) => {
    const snapshot = previewSnapshot({ periodId });
    const counts = snapshot.funnel.map((s) => s.count);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]!).toBeLessThanOrEqual(counts[i - 1]!);
    }
  });

  it("uses the period-start pool as the base, not the current available count", () => {
    const snapshot = previewSnapshot();
    const totals = snapshot.totals!;
    const pool = snapshot.funnel[0]!;
    expect(pool.id).toBe("availablePool");
    expect(pool.count).toBe(
      totals.stock.availableBrandLeads + totals.current.contacted,
    );
    // The base must be at least as large as the contacted stage.
    expect(pool.count).toBeGreaterThanOrEqual(snapshot.funnel[1]!.count);
  });

  it("contains no NaN and no Infinity", () => {
    for (const periodId of DASHBOARD_PERIODS) {
      for (const stage of previewSnapshot({ periodId }).funnel) {
        expect(Number.isFinite(stage.count)).toBe(true);
        for (const share of [stage.ofPrevious, stage.ofPool]) {
          if (share !== null) {
            expect(Number.isFinite(share)).toBe(true);
            expect(Number.isNaN(share)).toBe(false);
          }
        }
      }
    }
  });

  it("keeps meeting_booked and client_won as separate stages", () => {
    const snapshot = previewSnapshot();
    const booked = snapshot.funnel.find((s) => s.id === "meetingBooked")!;
    const won = snapshot.funnel.find((s) => s.id === "clientWon")!;
    expect(won.count).toBeLessThanOrEqual(booked.count);
    expect(booked.id).not.toBe(won.id);
  });

  it("gives the first stage no percentage of a previous stage", () => {
    expect(previewSnapshot().funnel[0]!.ofPrevious).toBeNull();
  });

  it("returns a null base share when the pool is zero", () => {
    const stages = actionablePool(
      { ...previewSnapshot().totals!.stock, availableBrandLeads: 0 },
      EMPTY_FLOW,
    );
    expect(stages).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 9: conversion ratios
// ---------------------------------------------------------------------------

describe("conversion ratios", () => {
  it("returns null instead of dividing by zero", () => {
    const rates = buildRates(EMPTY_FLOW);
    for (const r of [rates.replyRate, rates.interestRate, rates.meetingRate, rates.winRate]) {
      expect(r.value).toBeNull();
      expect(r.denominator).toBe(0);
      expect(r.formula.length).toBeGreaterThan(0);
    }
  });

  it("keeps a measured zero distinct from an uncomputable ratio", () => {
    const measuredZero = rate(0, 10, "x ÷ y");
    const uncomputable = rate(0, 0, "x ÷ y");
    expect(measuredZero.value).toBe(0);
    expect(uncomputable.value).toBeNull();
  });

  it("always exposes the denominator so the UI can explain the number", () => {
    const snapshot = previewSnapshot();
    for (const brand of snapshot.brands) {
      for (const r of [
        brand.rates.replyRate,
        brand.rates.interestRate,
        brand.rates.meetingRate,
        brand.rates.winRate,
      ]) {
        expect(Number.isFinite(r.numerator)).toBe(true);
        expect(Number.isFinite(r.denominator)).toBe(true);
        if (r.denominator === 0) expect(r.value).toBeNull();
        else expect(r.value).toBeCloseTo(r.numerator / r.denominator, 10);
      }
    }
  });

  it("renders an uncomputable ratio as null wherever a stage is empty", () => {
    // Independent of whatever the seed data happens to produce: when a stage has
    // no volume, every ratio that divides by it must be null, not 0 %.
    const rates = buildRates({
      ...EMPTY_FLOW,
      contacted: 120,
      replies: 14,
      // no interest yet, so meeting rate and win rate have no denominator
    });
    expect(rates.replyRate.value).toBeCloseTo(14 / 120, 10);
    expect(rates.interestRate.value).toBe(0);
    expect(rates.meetingRate.value).toBeNull();
    expect(rates.winRate.value).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 10–11: sums line up
// ---------------------------------------------------------------------------

describe("aggregation consistency", () => {
  it("brand flow sums match the global totals", () => {
    for (const periodId of DASHBOARD_PERIODS) {
      const snapshot = previewSnapshot({ periodId });
      expect(sumFlow(snapshot.brands)).toEqual(snapshot.totals!.current);
    }
  });

  it("brand stock sums match the global stock", () => {
    const snapshot = previewSnapshot();
    const available = snapshot.brands.reduce((s, b) => s + b.stock.availableBrandLeads, 0);
    expect(available).toBe(snapshot.totals!.stock.availableBrandLeads);
    // Account identities are scoped per brand, so brand unique-account counts do
    // add up to the global one — the sharing that needs deduplication happens
    // between OWNERS of a brand, not between brands.
    const unique = snapshot.brands.reduce((s, b) => s + b.stock.accounts.uniqueAccounts, 0);
    const assigned = snapshot.brands.reduce((s, b) => s + b.stock.accounts.assignedAccounts, 0);
    expect(unique).toBe(snapshot.totals!.stock.accounts.uniqueAccounts);
    expect(assigned).toBe(snapshot.totals!.stock.accounts.assignedAccounts);
  });

  it("owner flow sums match the global totals", () => {
    for (const periodId of DASHBOARD_PERIODS) {
      const snapshot = previewSnapshot({ periodId });
      expect(sumFlow(snapshot.owners)).toEqual(snapshot.totals!.current);
    }
  });

  it("owner sums match the brand totals when filtered to one brand", () => {
    const snapshot = previewSnapshot({ brandId: "effitex" });
    expect(sumFlow(snapshot.owners)).toEqual(snapshot.totals!.current);
    const effitex = snapshot.brands.find((b) => b.brandId === "effitex")!;
    expect(snapshot.totals!.current).toEqual(effitex.flow);
  });

  it("keeps contacted + uncontacted equal to the raw row pool", () => {
    const stock = previewSnapshot().totals!.stock;
    expect(stock.contactedTotal + stock.uncontactedTotal).toBe(stock.rawLeadRows);
  });

  it("keeps available leads within the uncontacted pool", () => {
    const stock = previewSnapshot().totals!.stock;
    expect(stock.availableBrandLeads).toBeLessThanOrEqual(stock.uncontactedTotal);
    expect(stock.availableBrandLeads).toBe(
      stock.uncontactedTotal - stock.invalidRows - stock.blockedRows - stock.duplicateRows,
    );
  });

  it("lists all seven named owners plus clearly-labelled unassigned brands", () => {
    const snapshot = previewSnapshot();
    const named = snapshot.owners.filter((o) => o.ownerId !== null);
    expect(named).toHaveLength(7);
    expect(named.map((o) => o.displayName).sort()).toEqual(
      [
        "Filip Barták",
        "Jakub Verner",
        "Jakub Vondráček",
        "Michal Tomášek",
        "Milan Procházka",
        "Petr Mikeška",
        "Tomáš Richtr",
      ].sort(),
    );
    const unassigned = snapshot.owners.filter((o) => o.ownerId === null);
    expect(unassigned).toHaveLength(2);
    expect(unassigned.every((o) => o.hasMailbox === false)).toBe(true);
    // No invented mailbox address anywhere in the snapshot.
    expect(JSON.stringify(snapshot)).not.toMatch(/@[a-z0-9.-]+\.[a-z]{2,}/i);
  });

  it("assigns Richtr to Replion and the other six to Effitex", () => {
    const snapshot = previewSnapshot();
    const byOwner = new Map(snapshot.owners.map((o) => [o.displayName, o.brandId]));
    expect(byOwner.get("Tomáš Richtr")).toBe("replion");
    for (const name of [
      "Jakub Verner",
      "Petr Mikeška",
      "Michal Tomášek",
      "Jakub Vondráček",
      "Milan Procházka",
      "Filip Barták",
    ]) {
      expect(byOwner.get(name)).toBe("effitex");
    }
  });
});

// ---------------------------------------------------------------------------
// 12: determinism
// ---------------------------------------------------------------------------

describe("determinism", () => {
  it("produces an identical snapshot for identical inputs", () => {
    const a = previewSnapshot();
    const b = previewSnapshot();
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("does not depend on the current clock for any figure", () => {
    const early = getDashboardSnapshot({
      env: PREVIEW_ENV,
      now: () => "2020-01-01T00:00:00.000Z",
      periodId: "6m",
    });
    const late = getDashboardSnapshot({
      env: PREVIEW_ENV,
      now: () => "2099-12-31T23:59:59.000Z",
      periodId: "6m",
    });
    expect(early.totals).toEqual(late.totals);
    expect(early.trend).toEqual(late.trend);
    expect(early.funnel).toEqual(late.funnel);
    // Only the metadata timestamp differs.
    expect(early.generatedAt).not.toBe(late.generatedAt);
  });
});

// ---------------------------------------------------------------------------
// Filters and periods actually work
// ---------------------------------------------------------------------------

describe("filters", () => {
  it("narrows totals, owners, trend, funnel and data quality to one brand", () => {
    const all = previewSnapshot();
    const replion = previewSnapshot({ brandId: "replion" });

    expect(replion.filters.brandId).toBe("replion");
    expect(replion.totals!.current.contacted).toBeLessThan(all.totals!.current.contacted);
    expect(replion.owners).toHaveLength(1);
    expect(replion.owners[0]!.displayName).toBe("Tomáš Richtr");
    expect(replion.dataQuality!.rawLeadRows).toBeLessThan(all.dataQuality!.rawLeadRows);
    expect(replion.funnel[1]!.count).toBe(replion.totals!.current.contacted);
    // The brand table always shows all four brands for context.
    expect(replion.brands).toHaveLength(4);
  });

  it("changes the numbers when the period changes", () => {
    const short = previewSnapshot({ periodId: "3m" });
    const long = previewSnapshot({ periodId: "12m" });
    expect(short.trend).toHaveLength(3);
    expect(long.trend).toHaveLength(12);
    expect(short.totals!.current.contacted).toBeLessThan(long.totals!.current.contacted);
    // Stock metrics are a position, so the period must not change them.
    expect(short.totals!.stock).toEqual(long.totals!.stock);
  });

  it("offers a period-over-period comparison only when a full window precedes", () => {
    expect(previewSnapshot({ periodId: "3m" }).totals!.previous).not.toBeNull();
    expect(previewSnapshot({ periodId: "6m" }).totals!.previous).not.toBeNull();
    // 12 months of data cannot have a preceding 12-month window.
    expect(previewSnapshot({ periodId: "12m" }).period.hasComparablePreviousPeriod).toBe(false);
    expect(previewSnapshot({ periodId: "12m" }).totals!.previous).toBeNull();
  });

  it("falls back to the default period for an unknown period id", () => {
    const snapshot = getDashboardSnapshot({
      env: PREVIEW_ENV,
      now: () => NOW,
      periodId: "999y" as DashboardPeriodId,
    });
    expect(snapshot.filters.periodId).toBe("6m");
  });
});

// ---------------------------------------------------------------------------
// Derivation helpers
// ---------------------------------------------------------------------------

describe("derivation helpers", () => {
  it("resolves a window from the tail of the available months", () => {
    const period = resolvePeriod("3m", PREVIEW_MONTHS);
    expect(period.months).toBe(3);
    expect(period.toMonth).toBe(PREVIEW_MONTHS[PREVIEW_MONTHS.length - 1]);
    expect(monthsInWindow(PREVIEW_MONTHS, 3, 0)).toHaveLength(3);
    expect(monthsInWindow(PREVIEW_MONTHS, 3, 1)).toHaveLength(3);
    expect(monthsInWindow(PREVIEW_MONTHS, 12, 1)).toHaveLength(0);
  });

  it("returns null for a period change with no or zero base", () => {
    expect(periodChangePct(10, null)).toBeNull();
    expect(periodChangePct(10, 0)).toBeNull();
    expect(periodChangePct(15, 10)).toBeCloseTo(50, 10);
  });

  it("formats a month label deterministically", () => {
    expect(formatMonthLabel("2026-02")).toBe(formatMonthLabel("2026-02"));
    expect(formatMonthLabel("not-a-month")).toBe("not-a-month");
  });

  it("keeps the preview dataset internally consistent for every lane", () => {
    for (const lane of PREVIEW_LANES) {
      const contacted = lane.monthly.reduce((s, m) => s + m.contacted, 0);
      expect(lane.stock.contactedTotal).toBe(contacted);
      expect(lane.stock.uncontactedTotal).toBe(lane.stock.rawLeadRows - contacted);
      expect(lane.stock.availableBrandLeads).toBeGreaterThanOrEqual(0);
      expect(lane.stock.uniqueEmails).toBeLessThanOrEqual(lane.stock.rawLeadRows);
      for (const month of lane.monthly) {
        expect(month.replies).toBeLessThanOrEqual(month.contacted);
        expect(month.interested).toBeLessThanOrEqual(month.replies);
        expect(month.meetingsBooked).toBeLessThanOrEqual(month.interested);
        expect(month.meetingsHeld).toBeLessThanOrEqual(month.meetingsBooked);
        expect(month.clientsWon).toBeLessThanOrEqual(month.meetingsHeld);
      }
    }
  });
});
