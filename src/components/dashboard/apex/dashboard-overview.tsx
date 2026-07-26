import * as React from "react";
import type { DashboardSnapshot } from "@/server/dashboard/contract";
import { BrandTable } from "./brand-table";
import { DashboardToolbar } from "./dashboard-toolbar";
import { DataQualityCard } from "./data-quality-card";
import { FunnelCard } from "./funnel-card";
import { KpiGrid } from "./kpi-grid";
import { OwnerTable } from "./owner-table";
import { TrendChart } from "./trend-chart";
import { UnavailableState } from "./unavailable-state";

/**
 * Composition of the whole overview from one snapshot.
 *
 * There is exactly one branch on the data mode, here at the top: either the
 * snapshot carries figures, or the empty state is shown. Individual sections
 * never ask "is this preview?" — they render the contract they were given.
 */
export function DashboardOverview({ snapshot }: { snapshot: DashboardSnapshot }) {
  const hasFigures = snapshot.source.hasFigures && snapshot.totals !== null;

  return (
    <div className="space-y-6">
      <DashboardToolbar snapshot={snapshot} />

      {!hasFigures ? (
        <UnavailableState snapshot={snapshot} />
      ) : (
        <>
          <KpiGrid snapshot={snapshot} />

          <div className="grid gap-4 xl:grid-cols-3">
            <TrendChart points={snapshot.trend} />
            <FunnelCard stages={snapshot.funnel} />
          </div>

          {/*
            The two wide tables each get a full row. Squeezing the owner table
            into a two-thirds column clipped its last columns behind a
            horizontal scrollbar, which is exactly how a number gets missed.
          */}
          <BrandTable brands={snapshot.brands} activeBrandId={snapshot.filters.brandId} />

          <OwnerTable owners={snapshot.owners} />

          {snapshot.dataQuality ? (
            <DataQualityCard quality={snapshot.dataQuality} />
          ) : null}
        </>
      )}
    </div>
  );
}
