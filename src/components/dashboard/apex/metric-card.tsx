import * as React from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { NO_DATA, num, signedPct } from "./format";

export interface MetricCardProps {
  readonly label: string;
  /** `null` renders the no-data dash, never a zero. */
  readonly value: number | null;
  /** Always-visible one-line explanation of what the number means. */
  readonly hint: string;
  readonly icon: LucideIcon;
  readonly accent?: string;
  /**
   * Period-over-period change in percent. Only pass a value when a full
   * comparable previous window exists — otherwise pass `null` and nothing is
   * shown, rather than an invented trend.
   */
  readonly changePct?: number | null;
  /** Explains the comparison basis; shown as a native tooltip. */
  readonly changeTitle?: string;
  /** e.g. "stav k dnešnímu dni" vs "za zvolené období". */
  readonly contextLabel?: string;
}

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "245 80% 66%",
  changePct = null,
  changeTitle,
  contextLabel,
}: MetricCardProps) {
  const hasChange = changePct !== null && Number.isFinite(changePct);
  const positive = (changePct ?? 0) > 0;
  const flat = (changePct ?? 0) === 0;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {/*
            `break-words` matters at 1366 px: seven cards in one row leave the
            label about 62 px, and "DOMLUVENÉ SCHŮZKY" is a single 69 px word
            once uppercase letter-spacing is applied, so it spilled past the
            card padding. Breaking the word keeps it inside its own box.
          */}
          <p className="text-[11px] font-medium uppercase leading-tight tracking-wide text-muted-foreground break-words">
            {label}
          </p>
          <p className="text-2xl font-semibold tabular leading-none tracking-tight">
            {value === null ? (
              <span className="text-muted-foreground">{NO_DATA}</span>
            ) : (
              num(value)
            )}
          </p>
        </div>
        <div
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
          style={{ background: `hsl(${accent} / 0.12)`, color: `hsl(${accent})` }}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </div>
      </div>

      <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>

      {/* Wraps rather than overflowing when the badge and the context label
          together exceed the card width at narrower desktop sizes. */}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1">
        {hasChange ? (
          <span
            title={changeTitle}
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
              flat
                ? "bg-surface-muted text-muted-foreground"
                : positive
                  ? "bg-success/10 text-success"
                  : "bg-destructive/10 text-destructive",
            )}
          >
            {flat ? (
              <ArrowRight className="h-3 w-3" aria-hidden />
            ) : positive ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden />
            ) : (
              <ArrowDownRight className="h-3 w-3" aria-hidden />
            )}
            {signedPct(changePct)}
          </span>
        ) : null}
        {contextLabel ? (
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
            {contextLabel}
          </span>
        ) : null}
      </div>
    </Card>
  );
}
