import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { DashboardSnapshot } from "@/server/dashboard/contract";
import { BrandTable } from "./brand-table";
import { DashboardToolbar } from "./dashboard-toolbar";
import { FunnelCard } from "./funnel-card";
import { KpiGrid } from "./kpi-grid";
import { TrendChart } from "./trend-chart";
import { UnavailableState } from "./unavailable-state";

/**
 * `/` — the executive overview, composed from one snapshot.
 *
 * There is exactly one branch on the data mode, here at the top: either the
 * snapshot carries figures, or the empty state is shown. Individual sections
 * never ask "is this preview?" — they render the contract they were given.
 *
 * The owner breakdown, the per-brand funnel shapes, the per-brand trends and the
 * data-quality panel live on `/performance`. They are deliberately NOT repeated
 * here: this page answers "how are we doing", that one answers "where exactly".
 * Keeping them apart is also what stopped this page from growing into a
 * three-screen scroll on a laptop.
 */
export function DashboardOverview({ snapshot }: { snapshot: DashboardSnapshot }) {
  const hasFigures = snapshot.source.hasFigures && snapshot.totals !== null;
  const performanceHref = snapshot.filters.brandId
    ? `/performance?brand=${snapshot.filters.brandId}&period=${snapshot.filters.periodId}`
    : `/performance?period=${snapshot.filters.periodId}`;

  return (
    <div className="space-y-6">
      <DashboardToolbar snapshot={snapshot} basePath="/" />

      {!hasFigures ? (
        <UnavailableState snapshot={snapshot} />
      ) : (
        <>
          <KpiGrid snapshot={snapshot} />

          <div className="grid gap-4 xl:grid-cols-3">
            <TrendChart points={snapshot.trend} />
            <FunnelCard stages={snapshot.funnel} />
          </div>

          <BrandTable brands={snapshot.brands} activeBrandId={snapshot.filters.brandId} />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-sm text-muted-foreground">
              Detail podle ownerů, tvar funnelu po brandech a kvalita dat jsou na
              stránce Výkon. Filtry se přenesou.
            </p>
            <Link
              href={performanceHref}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-surface-muted px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              Otevřít detail výkonu
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
