/**
 * Pure derivation for the dashboard contract.
 *
 * This is the single implementation of every dashboard business definition:
 * period windows, aggregation, conversion ratios and the funnel. Preview data
 * goes through it today and live data will go through the same functions in
 * Phase 2, so the two can never disagree about what a metric means.
 *
 * All functions are pure and take their inputs explicitly — no clocks, no
 * environment reads, no I/O.
 */

import { BRANDS, getPerson, personDisplayName } from "@/server/config/brands";
import { LEGACY_LEAD_SHEETS } from "@/server/config/legacy-sheets";
import type { BrandId } from "@/server/domain";
import type {
  BrandPerformance,
  ConversionRate,
  DashboardDataQuality,
  DashboardFilters,
  DashboardFlowMetrics,
  DashboardFunnelStage,
  DashboardPeriod,
  DashboardPeriodId,
  DashboardRates,
  DashboardStockMetrics,
  DashboardTotals,
  DashboardTrendPoint,
  OwnerPerformance,
} from "@/server/dashboard/contract";
import type { PreviewLane, PreviewMonthlyFlow } from "@/server/dashboard/preview/preview-dataset";

// ---------------------------------------------------------------------------
// Period
// ---------------------------------------------------------------------------

export const PERIOD_MONTHS: Readonly<Record<DashboardPeriodId, number>> = {
  "3m": 3,
  "6m": 6,
  "12m": 12,
};

export const PERIOD_LABELS: Readonly<Record<DashboardPeriodId, string>> = {
  "3m": "Poslední 3 měsíce",
  "6m": "Posledních 6 měsíců",
  "12m": "Posledních 12 měsíců",
};

/**
 * Resolve a period against the months actually present in the data.
 *
 * `hasComparablePreviousPeriod` is what gates the period-over-period change:
 * a delta is only ever shown when a full window of the same length precedes
 * this one in the dataset. Otherwise there is nothing honest to compare with.
 */
export function resolvePeriod(
  periodId: DashboardPeriodId,
  allMonths: readonly string[],
): DashboardPeriod {
  const months = Math.min(PERIOD_MONTHS[periodId], allMonths.length);
  const window = allMonths.slice(allMonths.length - months);
  return {
    id: periodId,
    label: PERIOD_LABELS[periodId],
    months,
    fromMonth: window[0] ?? "",
    toMonth: window[window.length - 1] ?? "",
    hasComparablePreviousPeriod: allMonths.length >= months * 2,
  };
}

export function monthsInWindow(
  allMonths: readonly string[],
  months: number,
  offsetWindows = 0,
): readonly string[] {
  const end = allMonths.length - offsetWindows * months;
  const start = end - months;
  if (start < 0 || end <= 0) return [];
  return allMonths.slice(start, end);
}

const MONTH_LABEL_FORMAT = new Intl.DateTimeFormat("cs-CZ", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

/** `2026-02` → `úno 26`. Deterministic: parsed from the string, never "now". */
export function formatMonthLabel(month: string): string {
  const parsed = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return month;
  return MONTH_LABEL_FORMAT.format(parsed);
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

/**
 * Build a ratio that can never be NaN or Infinity.
 *
 * A zero denominator yields `value: null`, which the UI renders as "—". A
 * displayed `0 %` would claim we measured a zero conversion, which is a
 * different and wrong statement.
 */
export function rate(numerator: number, denominator: number, formula: string): ConversionRate {
  const value = denominator > 0 ? numerator / denominator : null;
  return { value, numerator, denominator, formula };
}

export function buildRates(flow: DashboardFlowMetrics): DashboardRates {
  return {
    replyRate: rate(flow.replies, flow.contacted, "odpovědi ÷ osloveno"),
    interestRate: rate(flow.interested, flow.replies, "zájem ÷ odpovědi"),
    meetingRate: rate(flow.meetingsBooked, flow.interested, "schůzky ÷ zájem"),
    winRate: rate(flow.clientsWon, flow.meetingsBooked, "klienti ÷ schůzky"),
  };
}

// ---------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------

export const EMPTY_FLOW: DashboardFlowMetrics = {
  contacted: 0,
  replies: 0,
  interested: 0,
  meetingsBooked: 0,
  meetingsHeld: 0,
  clientsWon: 0,
  clientsLost: 0,
};

export function addFlow(a: DashboardFlowMetrics, b: DashboardFlowMetrics): DashboardFlowMetrics {
  return {
    contacted: a.contacted + b.contacted,
    replies: a.replies + b.replies,
    interested: a.interested + b.interested,
    meetingsBooked: a.meetingsBooked + b.meetingsBooked,
    meetingsHeld: a.meetingsHeld + b.meetingsHeld,
    clientsWon: a.clientsWon + b.clientsWon,
    clientsLost: a.clientsLost + b.clientsLost,
  };
}

function flowOfMonth(m: PreviewMonthlyFlow): DashboardFlowMetrics {
  return {
    contacted: m.contacted,
    replies: m.replies,
    interested: m.interested,
    meetingsBooked: m.meetingsBooked,
    meetingsHeld: m.meetingsHeld,
    clientsWon: m.clientsWon,
    clientsLost: m.clientsLost,
  };
}

/** Sum a lane's flow over an explicit set of months. */
export function laneFlowForMonths(
  lane: PreviewLane,
  months: readonly string[],
): DashboardFlowMetrics {
  const wanted = new Set(months);
  return lane.monthly
    .filter((m) => wanted.has(m.month))
    .reduce((acc, m) => addFlow(acc, flowOfMonth(m)), EMPTY_FLOW);
}

export const EMPTY_STOCK: DashboardStockMetrics = {
  rawLeadRows: 0,
  businessAccounts: 0,
  uniqueEmails: 0,
  contactedTotal: 0,
  uncontactedTotal: 0,
  invalidRows: 0,
  blockedRows: 0,
  duplicateRows: 0,
  availableBrandLeads: 0,
  reviewItems: 0,
};

export function addStock(
  a: DashboardStockMetrics,
  b: DashboardStockMetrics,
): DashboardStockMetrics {
  return {
    rawLeadRows: a.rawLeadRows + b.rawLeadRows,
    businessAccounts: a.businessAccounts + b.businessAccounts,
    uniqueEmails: a.uniqueEmails + b.uniqueEmails,
    contactedTotal: a.contactedTotal + b.contactedTotal,
    uncontactedTotal: a.uncontactedTotal + b.uncontactedTotal,
    invalidRows: a.invalidRows + b.invalidRows,
    blockedRows: a.blockedRows + b.blockedRows,
    duplicateRows: a.duplicateRows + b.duplicateRows,
    availableBrandLeads: a.availableBrandLeads + b.availableBrandLeads,
    reviewItems: a.reviewItems + b.reviewItems,
  };
}

export function laneStock(lane: PreviewLane): DashboardStockMetrics {
  return { ...lane.stock };
}

// ---------------------------------------------------------------------------
// Funnel
// ---------------------------------------------------------------------------

/**
 * The funnel base.
 *
 * `availableBrandLeads` alone would be WRONG as a funnel base: it counts leads
 * that are still untouched *now*, so it is not a superset of the leads already
 * contacted during the period. The honest base is the pool that was workable at
 * the START of the period:
 *
 *   actionablePool = availableBrandLeads(now) + contacted(during period)
 *
 * Contacting a lead moves it out of "available", so adding the period's contacts
 * back reconstructs the starting pool. This guarantees contacted ≤ pool.
 */
export function actionablePool(
  stock: DashboardStockMetrics,
  flow: DashboardFlowMetrics,
): number {
  return stock.availableBrandLeads + flow.contacted;
}

function share(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

export function buildFunnel(
  stock: DashboardStockMetrics,
  flow: DashboardFlowMetrics,
): DashboardFunnelStage[] {
  const pool = actionablePool(stock, flow);
  const steps: { id: DashboardFunnelStage["id"]; label: string; hint: string; count: number }[] = [
    {
      id: "availablePool",
      label: "Dostupný pool",
      hint: "Validní příležitosti na začátku období = aktuálně dostupné + oslovené v období.",
      count: pool,
    },
    {
      id: "contacted",
      label: "Osloveno",
      hint: "Leady, kterým byl v období odeslán první e-mail.",
      count: flow.contacted,
    },
    {
      id: "replied",
      label: "Odpovědělo",
      hint: "Skutečné lidské odpovědi. Automatické odpovědi, out-of-office a bounce se nepočítají.",
      count: flow.replies,
    },
    {
      id: "interested",
      label: "Projevilo zájem",
      hint: "Odpovědi s reálným obchodním zájmem. Odpověď sama zájem neznamená.",
      count: flow.interested,
    },
    {
      id: "meetingBooked",
      label: "Domluvená schůzka",
      hint: "Potvrzený termín schůzky. Domluvená schůzka není uzavřený klient.",
      count: flow.meetingsBooked,
    },
    {
      id: "clientWon",
      label: "Získaný klient",
      hint: "Písemně potvrzená placená spolupráce, objednávka nebo smlouva.",
      count: flow.clientsWon,
    },
  ];

  return steps.map((step, index) => {
    const previous = index > 0 ? steps[index - 1]!.count : null;
    return {
      ...step,
      ofPrevious: previous === null ? null : share(step.count, previous),
      ofPool: index === 0 ? null : share(step.count, pool),
    };
  });
}

// ---------------------------------------------------------------------------
// Breakdowns
// ---------------------------------------------------------------------------

const BRANDS_WITH_SHEET = new Set(LEGACY_LEAD_SHEETS.map((s) => s.brandId));

export function buildTrend(
  lanes: readonly PreviewLane[],
  months: readonly string[],
): DashboardTrendPoint[] {
  return months.map((month) => {
    const totals = lanes.reduce(
      (acc, lane) => {
        const point = lane.monthly.find((m) => m.month === month);
        if (!point) return acc;
        return {
          contacted: acc.contacted + point.contacted,
          replies: acc.replies + point.replies,
          meetingsBooked: acc.meetingsBooked + point.meetingsBooked,
          clientsWon: acc.clientsWon + point.clientsWon,
        };
      },
      { contacted: 0, replies: 0, meetingsBooked: 0, clientsWon: 0 },
    );
    return { month, label: formatMonthLabel(month), ...totals };
  });
}

export function buildBrandPerformance(
  lanes: readonly PreviewLane[],
  months: readonly string[],
): BrandPerformance[] {
  return BRANDS.map((brand) => {
    const brandLanes = lanes.filter((l) => l.brandId === brand.id);
    const stock = brandLanes.reduce((acc, l) => addStock(acc, laneStock(l)), EMPTY_STOCK);
    const flow = brandLanes.reduce(
      (acc, l) => addFlow(acc, laneFlowForMonths(l, months)),
      EMPTY_FLOW,
    );
    return {
      brandId: brand.id,
      displayName: brand.displayName,
      hasLeadSheet: BRANDS_WITH_SHEET.has(brand.id),
      hasMailbox: brandLanes.some((l) => l.hasMailbox),
      ownerCount: brandLanes.filter((l) => l.ownerId !== null).length,
      stock,
      flow,
      rates: buildRates(flow),
    };
  });
}

export function buildOwnerPerformance(
  lanes: readonly PreviewLane[],
  months: readonly string[],
): OwnerPerformance[] {
  const brandName = new Map(BRANDS.map((b) => [b.id, b.displayName]));
  return lanes.map((lane) => {
    const person = lane.ownerId ? getPerson(lane.ownerId) : null;
    const flow = laneFlowForMonths(lane, months);
    return {
      ownerId: lane.ownerId,
      displayName: person
        ? personDisplayName(person)
        : lane.unassignedLabel ?? "Nepřiřazeno",
      brandId: lane.brandId,
      brandDisplayName: brandName.get(lane.brandId) ?? lane.brandId,
      hasMailbox: lane.hasMailbox,
      stock: laneStock(lane),
      flow,
      rates: buildRates(flow),
    };
  });
}

export function buildDataQuality(stock: DashboardStockMetrics): DashboardDataQuality {
  return {
    rawLeadRows: stock.rawLeadRows,
    uniqueEmails: stock.uniqueEmails,
    invalidRows: stock.invalidRows,
    blockedRows: stock.blockedRows,
    duplicateRows: stock.duplicateRows,
    reviewItems: stock.reviewItems,
    rowsWithoutUniqueEmail: Math.max(0, stock.rawLeadRows - stock.uniqueEmails),
  };
}

// ---------------------------------------------------------------------------
// Filtering + totals
// ---------------------------------------------------------------------------

export function filterLanes(
  lanes: readonly PreviewLane[],
  brandId: BrandId | null,
): readonly PreviewLane[] {
  return brandId === null ? lanes : lanes.filter((l) => l.brandId === brandId);
}

export function buildTotals(
  lanes: readonly PreviewLane[],
  allMonths: readonly string[],
  period: DashboardPeriod,
): DashboardTotals {
  const currentMonths = monthsInWindow(allMonths, period.months, 0);
  const stock = lanes.reduce((acc, l) => addStock(acc, laneStock(l)), EMPTY_STOCK);
  const current = lanes.reduce(
    (acc, l) => addFlow(acc, laneFlowForMonths(l, currentMonths)),
    EMPTY_FLOW,
  );

  let previous: DashboardFlowMetrics | null = null;
  if (period.hasComparablePreviousPeriod) {
    const previousMonths = monthsInWindow(allMonths, period.months, 1);
    if (previousMonths.length === period.months) {
      previous = lanes.reduce(
        (acc, l) => addFlow(acc, laneFlowForMonths(l, previousMonths)),
        EMPTY_FLOW,
      );
    }
  }

  return { stock, current, previous };
}

/**
 * Period-over-period change in percent, or `null` when it cannot be computed
 * (no comparable previous window, or a zero base).
 */
export function periodChangePct(current: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function filtersFrom(
  brandId: BrandId | null,
  periodId: DashboardPeriodId,
): DashboardFilters {
  return { brandId, periodId };
}
