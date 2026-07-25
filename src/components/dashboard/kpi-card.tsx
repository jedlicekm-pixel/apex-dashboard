"use client";

import * as React from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface KpiCardProps {
  label: string;
  value: string;
  delta?: number; // percent change
  icon: LucideIcon;
  spark?: number[];
  accent?: string; // hsl
  suffix?: string;
}

export function KpiCard({
  label,
  value,
  delta,
  icon: Icon,
  spark = [],
  accent = "245 80% 66%",
  suffix,
}: KpiCardProps) {
  const id = React.useId().replace(/:/g, "");
  const data = spark.map((v, i) => ({ i, v }));
  const positive = (delta ?? 0) >= 0;

  return (
    <Card className="group relative overflow-hidden p-5 transition-colors hover:border-primary/30">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="text-2xl font-semibold tabular tracking-tight">
            {value}
            {suffix && (
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {suffix}
              </span>
            )}
          </p>
        </div>
        <div
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
          style={{
            background: `hsl(${accent} / 0.12)`,
            color: `hsl(${accent})`,
          }}
        >
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        {delta !== undefined ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium",
              positive
                ? "bg-success/10 text-success"
                : "bg-destructive/10 text-destructive",
            )}
          >
            {positive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(delta)}%
          </span>
        ) : (
          <span />
        )}
        {data.length > 1 && (
          <div className="kpi-spark h-9 w-24 opacity-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <defs>
                  <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={`hsl(${accent})`}
                      stopOpacity={0.45}
                    />
                    <stop
                      offset="100%"
                      stopColor={`hsl(${accent})`}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={`hsl(${accent})`}
                  strokeWidth={1.75}
                  fill={`url(#g${id})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  );
}
