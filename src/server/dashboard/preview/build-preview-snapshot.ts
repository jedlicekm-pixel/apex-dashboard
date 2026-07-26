/**
 * Turns the deterministic preview dataset into a `DashboardSnapshot`.
 *
 * It uses exactly the same derivation module (`../derive`) that live data will
 * use in Phase 2, so preview and live cannot drift apart on what a metric means.
 * The only thing special about preview is the SOURCE of the raw lanes and the
 * loud labelling.
 */

import { BRANDS } from "@/server/config/brands";
import type { BrandId } from "@/server/domain";
import {
  DASHBOARD_PERIODS,
  type DashboardPeriodId,
  type DashboardSnapshot,
} from "@/server/dashboard/contract";
import {
  buildBrandPerformance,
  buildDataQuality,
  buildFunnel,
  buildFunnelByBrand,
  buildOwnerPerformance,
  buildRates,
  buildTotals,
  buildTrend,
  buildTrendByBrand,
  filterLanes,
  filtersFrom,
  monthsInWindow,
  PERIOD_LABELS,
  resolvePeriod,
  stockForLanes,
} from "@/server/dashboard/derive";
import {
  PREVIEW_IMPORT_RUN,
  PREVIEW_LANES,
  PREVIEW_MONTHS,
} from "@/server/dashboard/preview/preview-dataset";

export interface BuildPreviewSnapshotOptions {
  readonly brandId: BrandId | null;
  readonly periodId: DashboardPeriodId;
  readonly generatedAt: string;
}

export function buildPreviewSnapshot(
  options: BuildPreviewSnapshotOptions,
): DashboardSnapshot {
  const period = resolvePeriod(options.periodId, PREVIEW_MONTHS);
  const windowMonths = monthsInWindow(PREVIEW_MONTHS, period.months, 0);
  const lanes = filterLanes(PREVIEW_LANES, options.brandId);

  const totals = buildTotals(lanes, PREVIEW_MONTHS, period);
  // Account numbers come from the lane set, never from adding per-owner totals.
  const stock = stockForLanes(lanes);

  return {
    source: {
      mode: "preview",
      label: "Preview data",
      isPreview: true,
      hasFigures: true,
      // A simulated run, not a real import. The header repeats this warning.
      lastSuccessfulImportAt: PREVIEW_IMPORT_RUN.completedAt,
      importRunStatus: PREVIEW_IMPORT_RUN.status,
      message:
        "Všechna čísla na této stránce jsou smyšlená ukázková data pro vývoj. " +
        "Nejde o živá produkční čísla a nepocházejí z Google Sheets.",
    },
    generatedAt: options.generatedAt,
    period,
    filters: filtersFrom(options.brandId, options.periodId),
    totals,
    rates: buildRates(totals.current),
    brands: buildBrandPerformance(PREVIEW_LANES, windowMonths),
    owners: buildOwnerPerformance(lanes, windowMonths),
    trend: buildTrend(lanes, windowMonths),
    funnel: buildFunnel(stock, totals.current),
    trendByBrand: buildTrendByBrand(lanes, windowMonths),
    funnelByBrand: buildFunnelByBrand(lanes, windowMonths),
    dataQuality: buildDataQuality(stock),
    latestImportRun: { ...PREVIEW_IMPORT_RUN },
    availableBrands: BRANDS.map((b) => ({ id: b.id, displayName: b.displayName })),
    availablePeriods: DASHBOARD_PERIODS.map((id) => ({ id, label: PERIOD_LABELS[id] })),
  };
}
