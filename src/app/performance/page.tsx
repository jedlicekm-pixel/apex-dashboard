import * as React from "react";
import { isBrandId } from "@/server/config/brands";
import type { BrandId } from "@/server/domain";
import { isDashboardPeriodId, type DashboardPeriodId } from "@/server/dashboard/contract";
import { DEFAULT_PERIOD_ID, getDashboardSnapshot } from "@/server/dashboard/snapshot-service";
import { PerformanceView } from "@/components/dashboard/apex/performance-view";

/**
 * `/performance` — company performance detail.
 *
 * Replaces the previous personal-productivity analytics, which read the client
 * store's `metrics` array. A store migration had permanently emptied that array,
 * so the page rendered empty charts while presenting itself as "Výkon" — right
 * next to a company dashboard showing real (preview) figures. That was the
 * confusing part: not that it was ugly, but that it looked like a second,
 * disagreeing source of truth.
 *
 * This is now a thin server component over the SAME snapshot service as `/`, so
 * both routes share one data contract, one derivation, one set of source modes
 * and one filter format.
 */

/** Env and filters are read per request; never statically prerendered. */
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  const brandParam = firstValue(params.brand);
  const brandId: BrandId | null =
    brandParam !== undefined && isBrandId(brandParam) ? brandParam : null;

  const periodParam = firstValue(params.period);
  const periodId: DashboardPeriodId = isDashboardPeriodId(periodParam)
    ? periodParam
    : DEFAULT_PERIOD_ID;

  const snapshot = getDashboardSnapshot({ brandId, periodId });

  return <PerformanceView snapshot={snapshot} />;
}
