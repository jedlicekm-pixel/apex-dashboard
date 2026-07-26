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
import type { DashboardTrendPoint } from "@/server/dashboard/contract";

const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

/**
 * Monthly trend for the selected period.
 *
 * Two Y axes on purpose: `osloveno` runs in the hundreds while `klienti` runs in
 * single digits. On one axis the late-funnel series would sit flat on the
 * baseline and look like zero, which is exactly the misreading to avoid.
 */
export function TrendChart({ points }: { points: readonly DashboardTrendPoint[] }) {
  const data = [...points];

  return (
    <Card className="xl:col-span-2">
      <CardHeader className="pb-2">
        <CardTitle>Vývoj v čase</CardTitle>
        <CardDescription>
          Měsíční hodnoty za zvolené období. Levá osa: osloveno a odpovědi.
          Pravá osa: schůzky a klienti.
        </CardDescription>
      </CardHeader>
      <CardContent className="h-[300px] pl-0">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Pro zvolené období nejsou k dispozici žádné body.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="apexContacted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(245 80% 66%)" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="hsl(245 80% 66%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" minTickGap={12} {...axisProps} />
              <YAxis yAxisId="left" width={38} {...axisProps} />
              <YAxis yAxisId="right" orientation="right" width={30} {...axisProps} />
              <Tooltip
                content={<ChartTooltip labelIsDate={false} />}
                cursor={{ stroke: "hsl(var(--border))" }}
              />
              <Legend
                verticalAlign="top"
                height={28}
                iconType="plainline"
                wrapperStyle={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}
              />
              <Area
                yAxisId="left"
                type="monotone"
                name="Osloveno"
                dataKey="contacted"
                stroke="hsl(245 80% 66%)"
                strokeWidth={2}
                fill="url(#apexContacted)"
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                name="Odpovědi"
                dataKey="replies"
                stroke="hsl(38 95% 58%)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                name="Schůzky"
                dataKey="meetingsBooked"
                stroke="hsl(152 58% 48%)"
                strokeWidth={2}
                dot={{ r: 2 }}
                isAnimationActive={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                name="Klienti"
                dataKey="clientsWon"
                stroke="hsl(280 70% 68%)"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={{ r: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
