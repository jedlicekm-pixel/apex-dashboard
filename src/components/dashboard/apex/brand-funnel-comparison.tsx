import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BrandFunnel } from "@/server/dashboard/contract";
import { NO_DATA, num, pct } from "./format";

const STAGE_ACCENT: Record<string, string> = {
  availablePool: "222 12% 58%",
  contacted: "245 80% 66%",
  replied: "38 95% 58%",
  interested: "280 70% 68%",
  meetingBooked: "152 58% 48%",
  clientWon: "152 58% 48%",
};

/**
 * Side-by-side funnels, one per brand.
 *
 * This is the value `/performance` adds over the overview: the brand table on
 * `/` gives the numbers, but not the SHAPE. Seeing the drop-off profiles next to
 * each other is what shows whether a brand loses people at first contact or at
 * the meeting stage — and those two problems have nothing in common.
 *
 * Each brand is scaled against its own pool, so the bars compare drop-off
 * profiles rather than brand size. The absolute counts are printed next to every
 * bar so the normalisation cannot mislead.
 */
export function BrandFunnelComparison({ funnels }: { funnels: readonly BrandFunnel[] }) {
  if (funnels.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Funnel podle brandů</CardTitle>
        <CardDescription>
          Každý brand je normalizovaný na svůj vlastní pool, takže se porovnává
          tvar propadu, ne velikost brandu. Procento je vůči předchozímu kroku.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {funnels.map((funnel) => {
          const base = funnel.stages[0]?.count ?? 0;
          const won = funnel.stages[funnel.stages.length - 1]?.count ?? 0;
          return (
            <div key={funnel.brandId} className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                <span className="truncate text-sm font-semibold">{funnel.displayName}</span>
                {base === 0 ? (
                  <Badge variant="secondary">bez dat</Badge>
                ) : (
                  <span className="tabular text-xs text-muted-foreground">
                    {num(won)} klientů z {num(base)}
                  </span>
                )}
              </div>

              {funnel.stages.map((stage) => {
                const width = base > 0 ? Math.max(1.5, (stage.count / base) * 100) : 0;
                return (
                  <div key={stage.id} className="space-y-1" title={stage.hint}>
                    <div className="flex items-baseline justify-between gap-2 text-[11px]">
                      <span className="truncate text-muted-foreground">{stage.label}</span>
                      <span className="flex shrink-0 items-baseline gap-1.5">
                        <span className="tabular font-medium text-foreground">
                          {num(stage.count)}
                        </span>
                        <span className="tabular text-muted-foreground/80">
                          {stage.ofPrevious === null ? NO_DATA : pct(stage.ofPrevious, 0)}
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${width}%`,
                          background: `hsl(${STAGE_ACCENT[stage.id] ?? "245 80% 66%"})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
