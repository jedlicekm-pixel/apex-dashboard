import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardFunnelStage } from "@/server/dashboard/contract";
import { NO_DATA, num, pct } from "./format";

const STAGE_ACCENT: Record<DashboardFunnelStage["id"], string> = {
  availablePool: "222 12% 58%",
  contacted: "245 80% 66%",
  replied: "38 95% 58%",
  interested: "280 70% 68%",
  meetingBooked: "152 58% 48%",
  clientWon: "152 58% 48%",
};

/**
 * The outreach funnel.
 *
 * The base is `availablePool` — the workable pool at the START of the period —
 * not the current `availableBrandLeads` KPI. Using the current figure would be
 * wrong: it excludes everything already contacted during the period, so it is
 * not a superset of the stages below it. See `derive.ts#actionablePool`.
 */
export function FunnelCard({ stages }: { stages: readonly DashboardFunnelStage[] }) {
  if (stages.length === 0) return null;
  const base = stages[0]?.count ?? 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Outreach funnel</CardTitle>
        <CardDescription>
          Základ je dostupný pool na začátku období = aktuálně dostupné leady +
          leady oslovené v období. Procenta jsou vůči předchozímu kroku.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {stages.map((stage, index) => {
          const width = base > 0 ? Math.max(2, (stage.count / base) * 100) : 0;
          const accent = STAGE_ACCENT[stage.id];
          return (
            <div key={stage.id} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-sm font-medium text-foreground" title={stage.hint}>
                  {index + 1}. {stage.label}
                </span>
                <span className="flex items-baseline gap-2 text-xs">
                  <span className="tabular text-base font-semibold text-foreground">
                    {num(stage.count)}
                  </span>
                  <span className="tabular text-muted-foreground">
                    {stage.ofPrevious === null
                      ? index === 0
                        ? "základ"
                        : NO_DATA
                      : `${pct(stage.ofPrevious)} z předchozího`}
                  </span>
                  {index > 0 ? (
                    <span className="tabular text-muted-foreground/70">
                      {stage.ofPool === null ? NO_DATA : `${pct(stage.ofPool)} z poolu`}
                    </span>
                  ) : null}
                </span>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
                role="presentation"
              >
                <div
                  className="h-full rounded-full transition-[width]"
                  style={{ width: `${width}%`, background: `hsl(${accent})` }}
                />
              </div>
              <p className="text-[11px] leading-snug text-muted-foreground">{stage.hint}</p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
