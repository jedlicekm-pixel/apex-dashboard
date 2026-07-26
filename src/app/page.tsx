import * as React from "react";
import { isBrandId } from "@/server/config/brands";
import type { BrandId } from "@/server/domain";
import { isDashboardPeriodId, type DashboardPeriodId } from "@/server/dashboard/contract";
import { DEFAULT_PERIOD_ID, getDashboardSnapshot } from "@/server/dashboard/snapshot-service";
import { DashboardOverview } from "@/components/dashboard/apex/dashboard-overview";

/**
 * The main dashboard — the company overview across all four brands.
 *
 * A SERVER component on purpose: the source decision (preview / live /
 * unavailable) and every aggregation happen on the server, in
 * `@/server/dashboard`. This page only reads the filters from the URL, asks for
 * a snapshot, and hands it to the presentation layer.
 *
 * Filters live in the query string (`?brand=…&period=…`) so changing them
 * re-runs the same server-side derivation. That keeps one implementation of
 * every business definition and makes the controls genuinely functional.
 *
 * The previous personal-productivity overview components (`kpi-card`,
 * `ai-summary`, `dashboard-charts`) are intentionally left in the repository
 * untouched — nothing else is removed, this route simply now renders the
 * company dashboard that the project is for.
 */

/** Env and filters are read per request; never statically prerendered. */
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function DashboardPage({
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

  return <DashboardOverview snapshot={snapshot} />;
}
