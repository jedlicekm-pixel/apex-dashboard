"use client";

import * as React from "react";
import { DayMetric } from "@/types";
import { performanceHeatmap } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const DOW = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];

export function HourWeekdayHeatmap({ metrics }: { metrics: DayMetric[] }) {
  const { hours, grid } = performanceHeatmap(metrics);
  const max = Math.max(1, ...grid.map((g) => g.value));
  // remap day index (0=Sun..6=Sat) to Mon-first order
  const dayOrder = [1, 2, 3, 4, 5, 6, 0];

  const valueAt = (day: number, hour: number) =>
    grid.find((g) => g.day === day && g.hour === hour)?.value ?? 0;

  return (
    <div className="overflow-x-auto pb-1 no-scrollbar">
      <div className="inline-block min-w-full">
        <div className="flex gap-[3px] pl-10 text-[10px] text-muted-foreground">
          {hours.map((h) => (
            <div key={h} className="w-[22px] shrink-0 text-center">
              {h}
            </div>
          ))}
        </div>
        <div className="mt-1 space-y-[3px]">
          {dayOrder.map((day, i) => (
            <div key={day} className="flex items-center gap-[3px]">
              <div className="w-9 shrink-0 text-[10px] text-muted-foreground">
                {DOW[i]}
              </div>
              {hours.map((h) => {
                const v = valueAt(day, h);
                const intensity = v / max;
                return (
                  <div
                    key={h}
                    title={`${DOW[i]} ${h}:00 · ${v} hovorů`}
                    className={cn(
                      "h-[22px] w-[22px] shrink-0 rounded-[3px] ring-1 ring-inset ring-black/10 transition-transform hover:scale-110",
                      v === 0 && "bg-surface-muted",
                    )}
                    style={
                      v > 0
                        ? {
                            backgroundColor: `hsl(245 80% 66% / ${0.18 + intensity * 0.82})`,
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
