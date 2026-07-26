"use client";

import * as React from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import type { BrandTrend } from "@/server/dashboard/contract";

const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  fontSize: 10,
  tickLine: false,
  axisLine: false,
} as const;

/**
 * Small multiples: one monthly chart per brand.
 *
 * The overview only has the aggregated series, which hides the thing that
 * matters most here — whether a brand is trending up or down independently of
 * the total. Each brand keeps its own Y scale, because comparing a brand doing
 * ~140 contacts a month against one doing ~5 on a shared axis would flatten the
 * smaller one into the baseline and read as zero.
 *
 * Outcomes (schůzky, klienti) sit on the right axis for the same reason.
 */
export function BrandTrendGrid({ trends }: { trends: readonly BrandTrend[] }) {
  const withData = trends.filter((t) =>
    t.points.some((p) => p.contacted > 0 || p.replies > 0),
  );
  if (withData.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Vývoj podle brandů</CardTitle>
        <CardDescription>
          Měsíční hodnoty za zvolené období, každý brand ve vlastním měřítku.
          Levá osa: osloveno a odpovědi. Pravá osa: schůzky a klienti. Brandy bez
          aktivity v období se nezobrazují.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 xl:grid-cols-2">
        {withData.map((trend) => (
          <div key={trend.brandId} className="min-w-0">
            <p className="mb-1 text-sm font-semibold">{trend.displayName}</p>
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={[...trend.points]}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={`bt-${trend.brandId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(245 80% 66%)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="hsl(245 80% 66%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis dataKey="label" minTickGap={16} {...axisProps} />
                  <YAxis yAxisId="left" width={30} {...axisProps} />
                  <YAxis yAxisId="right" orientation="right" width={24} {...axisProps} />
                  <Tooltip
                    content={<ChartTooltip labelIsDate={false} />}
                    cursor={{ stroke: "hsl(var(--border))" }}
                  />
                  <Legend
                    verticalAlign="top"
                    height={22}
                    iconType="plainline"
                    wrapperStyle={{ fontSize: 10, color: "hsl(var(--muted-foreground))" }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    name="Osloveno"
                    dataKey="contacted"
                    stroke="hsl(245 80% 66%)"
                    strokeWidth={1.75}
                    fill={`url(#bt-${trend.brandId})`}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    name="Odpovědi"
                    dataKey="replies"
                    stroke="hsl(38 95% 58%)"
                    strokeWidth={1.75}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    name="Schůzky"
                    dataKey="meetingsBooked"
                    stroke="hsl(152 58% 48%)"
                    strokeWidth={1.75}
                    dot={{ r: 1.6 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    name="Klienti"
                    dataKey="clientsWon"
                    stroke="hsl(280 70% 68%)"
                    strokeWidth={1.75}
                    strokeDasharray="4 3"
                    dot={{ r: 1.6 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
