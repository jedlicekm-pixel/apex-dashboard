import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number, opts?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat("cs-CZ", opts).format(n);
}

export function formatPercent(n: number, digits = 1) {
  return `${n.toFixed(digits)}%`;
}

export function formatDate(d: string | Date | null | undefined, fallback = "—") {
  if (!d) return fallback;
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function relativeDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  const diff = date.getTime() - Date.now();
  const days = Math.round(diff / 86400000);
  const rtf = new Intl.RelativeTimeFormat("cs", { numeric: "auto" });
  if (Math.abs(days) >= 1) return rtf.format(days, "day");
  const hours = Math.round(diff / 3600000);
  if (Math.abs(hours) >= 1) return rtf.format(hours, "hour");
  const mins = Math.round(diff / 60000);
  return rtf.format(mins, "minute");
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now()
    .toString(36)
    .slice(-4)}`;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function isoDaysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Parse "YYYY-MM-DD" or any Date string into a Date at local midnight.
 *  Returns null on invalid input. */
export function parseIsoDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  // Plain YYYY-MM-DD lands at UTC midnight via the Date ctor which then
  // shifts by tz; bypass that by constructing locally.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Serialize a Date to "YYYY-MM-DD" using local components. */
export function dateToIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Add N business days (skip Sat=6 + Sun=0). N may be 0. */
export function addBusinessDays(start: Date, n: number): Date {
  const d = new Date(start);
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d;
}

/** Add N calendar days, then if landing on Sat/Sun push to next Monday. */
export function addDaysSkipWeekend(start: Date, n: number): Date {
  const d = new Date(start);
  d.setDate(d.getDate() + n);
  const wd = d.getDay();
  if (wd === 6) d.setDate(d.getDate() + 2); // Sat → Mon
  else if (wd === 0) d.setDate(d.getDate() + 1); // Sun → Mon
  return d;
}

/** Compute the 6 follow-up email dates derived from the first-email date.
 *  Returns ISO strings (YYYY-MM-DD) for follow-ups 2..7. */
export function computeFollowUpDates(firstEmailIso: string | null | undefined): {
  fu1: string | null;
  fu2: string | null;
  fu3: string | null;
  fu4: string | null;
  fu5: string | null;
  fu6: string | null;
} {
  const empty = {
    fu1: null,
    fu2: null,
    fu3: null,
    fu4: null,
    fu5: null,
    fu6: null,
  };
  const start = parseIsoDate(firstEmailIso);
  if (!start) return empty;
  // 2nd email: +3 business days
  const fu1d = addBusinessDays(start, 3);
  // 3rd email: +7 business days from first email
  const fu2d = addBusinessDays(start, 7);
  // 4th–7th emails: +30 calendar days each from the previous, weekend → Mon
  const fu3d = addDaysSkipWeekend(fu2d, 30);
  const fu4d = addDaysSkipWeekend(fu3d, 30);
  const fu5d = addDaysSkipWeekend(fu4d, 30);
  const fu6d = addDaysSkipWeekend(fu5d, 30);
  return {
    fu1: dateToIso(fu1d),
    fu2: dateToIso(fu2d),
    fu3: dateToIso(fu3d),
    fu4: dateToIso(fu4d),
    fu5: dateToIso(fu5d),
    fu6: dateToIso(fu6d),
  };
}

/** seeded pseudo-random for stable, deterministic mock series */
export function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
