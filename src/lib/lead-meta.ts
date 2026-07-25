import { LeadStatus, Priority } from "@/types";

export const LEAD_STATUSES: LeadStatus[] = [
  "New",
  "Contacted",
  "Follow-up",
  "Meeting",
  "Won",
  "Lost",
];

export const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** dot + text + soft bg classes per status */
export const STATUS_STYLE: Record<
  LeadStatus,
  { dot: string; text: string; bg: string; ring: string }
> = {
  New: {
    dot: "bg-sky-400",
    text: "text-sky-300",
    bg: "bg-sky-500/10",
    ring: "ring-sky-500/20",
  },
  Contacted: {
    dot: "bg-violet-400",
    text: "text-violet-300",
    bg: "bg-violet-500/10",
    ring: "ring-violet-500/20",
  },
  "Follow-up": {
    dot: "bg-amber-400",
    text: "text-amber-300",
    bg: "bg-amber-500/10",
    ring: "ring-amber-500/20",
  },
  Meeting: {
    dot: "bg-cyan-400",
    text: "text-cyan-300",
    bg: "bg-cyan-500/10",
    ring: "ring-cyan-500/20",
  },
  Won: {
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    bg: "bg-emerald-500/10",
    ring: "ring-emerald-500/20",
  },
  Lost: {
    dot: "bg-rose-400",
    text: "text-rose-300",
    bg: "bg-rose-500/10",
    ring: "ring-rose-500/20",
  },
};

export const PRIORITY_STYLE: Record<
  Priority,
  { text: string; bg: string; bars: number }
> = {
  Low: { text: "text-slate-300", bg: "bg-slate-500/10", bars: 1 },
  Medium: { text: "text-sky-300", bg: "bg-sky-500/10", bars: 2 },
  High: { text: "text-amber-300", bg: "bg-amber-500/10", bars: 3 },
  Urgent: { text: "text-rose-300", bg: "bg-rose-500/10", bars: 4 },
};
