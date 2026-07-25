"use client";

import { formatDate } from "@/lib/utils";

interface TooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  labelIsDate?: boolean;
  unit?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  labelIsDate = true,
  unit = "",
}: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="mb-1 font-medium text-foreground">
        {labelIsDate ? formatDate(label) : label}
      </p>
      <div className="space-y-0.5">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: p.color || p.stroke || p.fill }}
            />
            <span className="text-muted-foreground">{p.name}</span>
            <span className="ml-auto font-medium tabular text-foreground">
              {typeof p.value === "number"
                ? p.value.toLocaleString()
                : p.value}
              {unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
