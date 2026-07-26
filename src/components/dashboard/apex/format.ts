import { formatNumber } from "@/lib/utils";
import type { ConversionRate } from "@/server/dashboard/contract";

/** The single placeholder for "no data". Never render a 0 in its place. */
export const NO_DATA = "—";

export function num(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_DATA;
  return formatNumber(value);
}

/**
 * Render a ratio. A null value (zero denominator) becomes the no-data dash —
 * never `0 %`, never `NaN`, never `Infinity`.
 */
export function pct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_DATA;
  return `${(value * 100).toFixed(digits).replace(".", ",")} %`;
}

/** Signed period-over-period change. Null when it is not computable. */
export function signedPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_DATA;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits).replace(".", ",")} %`;
}

/** Tooltip/`title` text explaining exactly how a ratio was computed. */
export function rateExplanation(r: ConversionRate): string {
  return `${r.formula} = ${formatNumber(r.numerator)} ÷ ${formatNumber(r.denominator)}${
    r.denominator === 0 ? " — nelze spočítat, jmenovatel je nula" : ""
  }`;
}
