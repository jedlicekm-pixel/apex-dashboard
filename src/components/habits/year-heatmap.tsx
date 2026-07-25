"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface Props {
  /** returns intensity 0..4 for a given ISO date (or -1 to render empty) */
  getLevel: (dateISO: string) => number;
  weeks?: number;
  colorVar?: string; // hsl triplet
  onToggle?: (dateISO: string) => void;
}

const DAY_MS = 86400000;

export function YearHeatmap({
  getLevel,
  weeks = 53,
  colorVar = "245 80% 66%",
  onToggle,
}: Props) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // start on the Sunday of the earliest week
  const start = new Date(today.getTime() - (weeks * 7 - 1) * DAY_MS);
  start.setDate(start.getDate() - start.getDay());

  const columns: { date: Date; iso: string }[][] = [];
  let cursor = new Date(start);
  for (let w = 0; w < weeks; w++) {
    const col: { date: Date; iso: string }[] = [];
    for (let d = 0; d < 7; d++) {
      col.push({ date: new Date(cursor), iso: cursor.toISOString().slice(0, 10) });
      cursor = new Date(cursor.getTime() + DAY_MS);
    }
    columns.push(col);
  }

  const monthLabels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  columns.forEach((col, i) => {
    const m = col[0].date.getMonth();
    if (m !== lastMonth) {
      monthLabels.push({
        col: i,
        label: col[0].date.toLocaleDateString("cs-CZ", { month: "short" }),
      });
      lastMonth = m;
    }
  });

  return (
    <div className="overflow-x-auto pb-1 no-scrollbar">
      <div className="inline-block">
        {/* month labels */}
        <div className="mb-1 flex pl-7 text-[10px] text-muted-foreground">
          {columns.map((_, i) => {
            const m = monthLabels.find((x) => x.col === i);
            return (
              <div key={i} className="w-[13px] shrink-0">
                {m?.label}
              </div>
            );
          })}
        </div>
        <div className="flex gap-[3px]">
          {/* weekday labels */}
          <div className="mr-1 flex w-6 flex-col gap-[3px] text-[9px] text-muted-foreground">
            {["", "Po", "", "St", "", "Pá", ""].map((d, i) => (
              <div key={i} className="flex h-[10px] items-center">
                {d}
              </div>
            ))}
          </div>
          {columns.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-[3px]">
              {col.map(({ iso, date }) => {
                const future = date.getTime() > today.getTime();
                const lvl = future ? -1 : getLevel(iso);
                return (
                  <button
                    key={iso}
                    disabled={future || !onToggle}
                    onClick={() => onToggle?.(iso)}
                    title={`${iso}${lvl > 0 ? " · hotovo" : ""}`}
                    className={cn(
                      "h-[10px] w-[10px] rounded-[2px] transition-transform",
                      future ? "opacity-0" : "ring-1 ring-inset ring-black/10",
                      lvl <= 0 && !future && "bg-surface-muted",
                      onToggle && "hover:scale-125",
                    )}
                    style={
                      lvl > 0
                        ? {
                            backgroundColor: `hsl(${colorVar} / ${[0, 0.35, 0.55, 0.78, 1][Math.min(4, lvl)]})`,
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
