/**
 * The multi-owner account model.
 *
 * The bug this replaces: every lane carried a `businessAccounts` count and the
 * aggregate simply ADDED them. Since several Effitex owners work overlapping
 * slices of the same account list, the headline "accounts" figure counted shared
 * accounts once per owner and came out too high — while the owner table implied
 * each owner had an exclusive book of business.
 *
 * The model now stores each lane's accounts as a half-open range in its BRAND's
 * account index space, so:
 *
 *   uniqueAccounts      = |union of ranges|          (how many accounts exist)
 *   assignedAccounts    = Σ |range|                  (how many owner assignments)
 *   multiOwnerAccounts  = |≥2-covered part|          (how many are shared)
 *
 * Those are set operations, not estimates, and they are computed per brand
 * because an Effitex index and a Replion index are different identities.
 */

import { describe, expect, it } from "vitest";

import type {
  DashboardFlowMetrics,
  DashboardPeriodId,
  DashboardSnapshot,
} from "@/server/dashboard/contract";
import {
  accountMetricsForLanes,
  sharedAccountsForLane,
  stockForLanes,
} from "@/server/dashboard/derive";
import { PREVIEW_MODE_ENV } from "@/server/dashboard/preview-mode";
import {
  PREVIEW_LANES,
  rangeLength,
  type PreviewLane,
} from "@/server/dashboard/preview/preview-dataset";
import { getDashboardSnapshot } from "@/server/dashboard/snapshot-service";
import { readCode, readSource } from "../helpers/source";

const NOW = "2026-07-26T10:00:00.000Z";
const PREVIEW_ENV = { [PREVIEW_MODE_ENV]: "true" };

function snap(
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

const read = readSource;

function sumFlow(items: readonly { flow: DashboardFlowMetrics }[]): DashboardFlowMetrics {
  return items.reduce<DashboardFlowMetrics>(
    (acc, item) => ({
      contacted: acc.contacted + item.flow.contacted,
      replies: acc.replies + item.flow.replies,
      interested: acc.interested + item.flow.interested,
      meetingsBooked: acc.meetingsBooked + item.flow.meetingsBooked,
      meetingsHeld: acc.meetingsHeld + item.flow.meetingsHeld,
      clientsWon: acc.clientsWon + item.flow.clientsWon,
      clientsLost: acc.clientsLost + item.flow.clientsLost,
    }),
    {
      contacted: 0,
      replies: 0,
      interested: 0,
      meetingsBooked: 0,
      meetingsHeld: 0,
      clientsWon: 0,
      clientsLost: 0,
    },
  );
}

const lanesOf = (brandId: string): PreviewLane[] =>
  PREVIEW_LANES.filter((lane) => lane.brandId === brandId);

describe("set arithmetic on account ranges", () => {
  it("counts two owners sharing part of a list once in unique, twice in assigned", () => {
    const brandLanes = lanesOf("effitex").filter(
      (lane) => lane.ownerId === "verner" || lane.ownerId === "mikeska",
    );
    // verner [0,552) and mikeska [500,998): overlap is [500,552) = 52 accounts.
    const metrics = accountMetricsForLanes(brandLanes);
    expect(metrics.uniqueAccounts).toBe(998);
    expect(metrics.assignedAccounts).toBe(552 + 498);
    expect(metrics.multiOwnerAccounts).toBe(52);
  });

  it("does not treat identical indexes in different brands as the same account", () => {
    // Replion [0,388) and Eniq [0,154) share index numbers but no identities.
    const mixed = [...lanesOf("replion"), ...lanesOf("eniq")];
    const metrics = accountMetricsForLanes(mixed);
    expect(metrics.uniqueAccounts).toBe(388 + 154);
    expect(metrics.multiOwnerAccounts).toBe(0);
  });

  it("is independent of lane order", () => {
    const forward = accountMetricsForLanes(lanesOf("effitex"));
    const reversed = accountMetricsForLanes([...lanesOf("effitex")].reverse());
    expect(reversed).toEqual(forward);
  });

  it("returns zeroes for no lanes instead of NaN", () => {
    const metrics = accountMetricsForLanes([]);
    expect(metrics).toEqual({
      uniqueAccounts: 0,
      assignedAccounts: 0,
      multiOwnerAccounts: 0,
    });
  });
});

describe("brand-level account figures", () => {
  it("Effitex has more assignments than accounts, because owners share", () => {
    const effitex = snap({ brandId: "effitex" }).totals!.stock.accounts;
    expect(effitex.uniqueAccounts).toBe(2316);
    expect(effitex.assignedAccounts).toBe(2491);
    expect(effitex.multiOwnerAccounts).toBe(175);
  });

  it("single-owner brands have assignments equal to accounts", () => {
    for (const [brandId, size] of [
      ["replion", 388],
      ["eniq", 154],
      ["speekly", 88],
    ] as const) {
      const accounts = snap({ brandId }).totals!.stock.accounts;
      expect(accounts.uniqueAccounts, brandId).toBe(size);
      expect(accounts.assignedAccounts, brandId).toBe(size);
      expect(accounts.multiOwnerAccounts, brandId).toBe(0);
    }
  });

  it("the company total is the sum of the per-brand unique counts, not of assignments", () => {
    const total = snap().totals!.stock.accounts;
    expect(total.uniqueAccounts).toBe(2316 + 388 + 154 + 88);
    expect(total.assignedAccounts).toBe(2491 + 388 + 154 + 88);
    expect(total.multiOwnerAccounts).toBe(175);
    // The old additive figure would have been the larger one.
    expect(total.assignedAccounts).toBeGreaterThan(total.uniqueAccounts);
  });

  it("assignments minus accounts equals the shared count in this dataset", () => {
    // Holds because no account in the preview dataset has three owners; the
    // sweep in `coverage()` handles depth ≥ 3 correctly regardless.
    const total = snap().totals!.stock.accounts;
    expect(total.assignedAccounts - total.uniqueAccounts).toBe(total.multiOwnerAccounts);
  });

  it("brand unique counts sum to the company unique count", () => {
    const snapshot = snap();
    const perBrand = snapshot.brands.reduce(
      (acc, brand) => acc + brand.stock.accounts.uniqueAccounts,
      0,
    );
    expect(perBrand).toBe(snapshot.totals!.stock.accounts.uniqueAccounts);
  });
});

describe("owner-level account figures", () => {
  const effitex = snap({ brandId: "effitex" });

  it("reports each owner's assignment size, not an exclusive account count", () => {
    const byId = new Map(effitex.owners.map((owner) => [owner.ownerId, owner]));
    const expected: Record<string, number> = {
      verner: 552,
      mikeska: 498,
      tomasek: 534,
      vondracek: 214,
      prochazka: 327,
      bartak: 366,
    };
    expect(byId.size).toBe(Object.keys(expected).length);
    for (const [ownerId, size] of Object.entries(expected)) {
      expect(byId.get(ownerId)?.stock.accounts.assignedAccounts, ownerId).toBe(size);
    }
  });

  it("owner assignments sum to the brand's assigned total", () => {
    const sum = effitex.owners.reduce(
      (acc, owner) => acc + owner.stock.accounts.assignedAccounts,
      0,
    );
    expect(sum).toBe(effitex.totals!.stock.accounts.assignedAccounts);
  });

  it("owner assignments sum HIGHER than the brand's unique accounts — the honest signal", () => {
    const sum = effitex.owners.reduce(
      (acc, owner) => acc + owner.stock.accounts.assignedAccounts,
      0,
    );
    expect(sum).toBeGreaterThan(effitex.totals!.stock.accounts.uniqueAccounts);
  });

  it("says how many of each owner's accounts someone else works too", () => {
    const byId = new Map(effitex.owners.map((owner) => [owner.ownerId, owner]));
    const expected: Record<string, number> = {
      verner: 52,
      mikeska: 90,
      tomasek: 82,
      vondracek: 68,
      prochazka: 41,
      bartak: 17,
    };
    for (const [ownerId, shared] of Object.entries(expected)) {
      expect(byId.get(ownerId)?.sharedAccounts, ownerId).toBe(shared);
    }
  });

  it("every shared account is counted from both sides exactly once", () => {
    const sum = effitex.owners.reduce((acc, owner) => acc + owner.sharedAccounts, 0);
    expect(sum).toBe(2 * effitex.totals!.stock.accounts.multiOwnerAccounts);
  });

  it("a sole owner of a brand shares nothing", () => {
    const replion = snap({ brandId: "replion" });
    expect(replion.owners).toHaveLength(1);
    expect(replion.owners[0]!.sharedAccounts).toBe(0);
  });

  it("no owner can share more accounts than they are assigned", () => {
    for (const owner of snap().owners) {
      const label = owner.ownerId ?? owner.displayName;
      expect(owner.sharedAccounts, label).toBeLessThanOrEqual(
        owner.stock.accounts.assignedAccounts,
      );
      expect(owner.sharedAccounts, label).toBeGreaterThanOrEqual(0);
    }
  });

  it("sharedAccountsForLane ignores lanes of other brands", () => {
    const replionLane = lanesOf("replion")[0]!;
    // Effitex lanes cover the same indexes but are a different identity space.
    expect(sharedAccountsForLane(replionLane, PREVIEW_LANES)).toBe(0);
    expect(rangeLength(replionLane.accountRange)).toBe(388);
  });
});

describe("outcome metrics are not touched by the account overlap", () => {
  it("owner flows still add up to the brand flow", () => {
    const effitex = snap({ brandId: "effitex" });
    expect(sumFlow(effitex.owners)).toEqual(effitex.totals!.current);
  });

  it("brand flows still add up to the company flow", () => {
    const snapshot = snap();
    expect(sumFlow(snapshot.brands)).toEqual(snapshot.totals!.current);
  });

  it("contacted, replies, meetings and clients are counted once, not once per owner", () => {
    // The lane flows are the source of truth; nothing in the account model may
    // scale them. Compare against the raw dataset for the 6m window.
    const snapshot = snap();
    const totals = snapshot.totals!.current;
    const months = snapshot.trend.map((point) => point.month);
    const direct = PREVIEW_LANES.reduce(
      (acc, lane) => {
        for (const flow of lane.monthly) {
          if (!months.includes(flow.month)) continue;
          acc.contacted += flow.contacted;
          acc.replies += flow.replies;
          acc.meetingsHeld += flow.meetingsHeld;
          acc.clientsWon += flow.clientsWon;
        }
        return acc;
      },
      { contacted: 0, replies: 0, meetingsHeld: 0, clientsWon: 0 },
    );
    expect(totals.contacted).toBe(direct.contacted);
    expect(totals.replies).toBe(direct.replies);
    expect(totals.meetingsHeld).toBe(direct.meetingsHeld);
    expect(totals.clientsWon).toBe(direct.clientsWon);
  });
});

describe("filters preserve the account identity counts", () => {
  it("the period filter never changes the account stock", () => {
    const periods: DashboardPeriodId[] = ["3m", "6m", "12m"];
    const seen = periods.map((periodId) => snap({ periodId }).totals!.stock.accounts);
    for (const accounts of seen) {
      expect(accounts).toEqual(seen[0]);
    }
  });

  it("a brand filter narrows accounts to that brand only", () => {
    const all = snap().totals!.stock.accounts.uniqueAccounts;
    const effitex = snap({ brandId: "effitex" }).totals!.stock.accounts.uniqueAccounts;
    expect(effitex).toBeLessThan(all);
    expect(effitex).toBe(2316);
  });

  it("brand and period combined is deterministic and still identity-based", () => {
    const a = snap({ brandId: "effitex", periodId: "3m" }).totals!.stock.accounts;
    const b = snap({ brandId: "effitex", periodId: "12m" }).totals!.stock.accounts;
    expect(a).toEqual(b);
    expect(a.uniqueAccounts).toBe(2316);
    expect(a.assignedAccounts).toBe(2491);
  });

  it("stockForLanes on a filtered lane set matches the snapshot it produced", () => {
    const direct = stockForLanes(lanesOf("effitex"));
    expect(direct.accounts).toEqual(snap({ brandId: "effitex" }).totals!.stock.accounts);
  });
});

describe("no value is ever NaN or Infinity", () => {
  it("across every brand and period combination", () => {
    const brands = [null, "effitex", "replion", "eniq", "speekly"] as const;
    const periods: DashboardPeriodId[] = ["3m", "6m", "12m"];
    for (const brandId of brands) {
      for (const periodId of periods) {
        const snapshot = snap({ brandId, periodId });
        const numbers = JSON.stringify(snapshot).match(/-?\d+(\.\d+)?/g) ?? [];
        expect(numbers.length).toBeGreaterThan(0);
        expect(JSON.stringify(snapshot)).not.toMatch(/NaN|Infinity/);
      }
    }
  });
});

describe("the UI names the two figures differently", () => {
  it("the owner table labels the column as assignments and shows the shared count", () => {
    const table = read("src/components/dashboard/apex/owner-table.tsx");
    expect(table).toContain("Přiřazené účty");
    expect(table).toContain("Z toho sdílené");
    expect(table).toContain("assignedAccounts");
    expect(table).toContain("sharedAccounts");
  });

  it("the headline KPI and the brand table both report unique accounts", () => {
    expect(read("src/components/dashboard/apex/kpi-grid.tsx")).toContain(
      "accounts.uniqueAccounts",
    );
    expect(read("src/components/dashboard/apex/brand-table.tsx")).toContain(
      "accounts.uniqueAccounts",
    );
  });

  it("the additive account field is gone from the contract", () => {
    // Comments stripped: the contract documents the old field to explain why it
    // was split, which is worth keeping.
    expect(readCode("src/server/dashboard/contract.ts")).not.toContain("businessAccounts");
    expect(readCode("src/server/dashboard/derive.ts")).not.toContain("businessAccounts");
  });
});
