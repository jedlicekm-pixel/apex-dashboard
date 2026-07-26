import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { DashboardSnapshot } from "@/server/dashboard/contract";
import { BrandFunnelComparison } from "./brand-funnel-comparison";
import { BrandTrendGrid } from "./brand-trend-grid";
import { DashboardToolbar } from "./dashboard-toolbar";
import { DataQualityCard } from "./data-quality-card";
import { OwnerTable } from "./owner-table";
import { UnavailableState } from "./unavailable-state";

/**
 * `/performance` — the company performance detail view.
 *
 * ===========================================================================
 * WHY THIS ROUTE EXISTS AT ALL
 * ===========================================================================
 * It used to render a personal-productivity dashboard (calls, habits, focus
 * hours) reading a store field that a data migration had permanently emptied, so
 * it showed nothing useful and actively contradicted the company dashboard on
 * `/`. Two competing "performance" pages is worse than one.
 *
 * It now renders the SAME `DashboardSnapshot` as `/`, through the same server
 * derivation, with the same source modes and the same filters — there is no
 * second data model. The split is by depth, not by data:
 *
 *   `/`            executive overview — KPIs, aggregate trend, aggregate funnel,
 *                  brand summary table
 *   `/performance` detail — per-brand funnel shapes, per-brand trends, owner
 *                  breakdown, data quality
 *
 * Nothing is duplicated between them, so neither page is a hollow copy.
 */
export function PerformanceView({ snapshot }: { snapshot: DashboardSnapshot }) {
  const hasFigures = snapshot.source.hasFigures && snapshot.totals !== null;
  const overviewHref = snapshot.filters.brandId
    ? `/?brand=${snapshot.filters.brandId}&period=${snapshot.filters.periodId}`
    : `/?period=${snapshot.filters.periodId}`;

  return (
    <div className="space-y-6">
      <DashboardToolbar
        snapshot={snapshot}
        basePath="/performance"
        title="Výkon — detail"
        subtitle="Tvar funnelu a vývoj po jednotlivých brandech, výkon ownerů a kvalita dat. Stejná data i filtry jako hlavní přehled."
      />

      {!hasFigures ? (
        <UnavailableState snapshot={snapshot} />
      ) : (
        <>
          <BrandFunnelComparison funnels={snapshot.funnelByBrand} />
          <BrandTrendGrid trends={snapshot.trendByBrand} />
          <OwnerTable owners={snapshot.owners} />
          {snapshot.dataQuality ? (
            <DataQualityCard quality={snapshot.dataQuality} />
          ) : null}
        </>
      )}

      <div className="pt-1">
        <Link
          href={overviewHref}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Zpět na hlavní přehled
        </Link>
      </div>
    </div>
  );
}
