/**
 * Auto-detected lead tags derived from the free-text Notes column.
 *
 * The architecture is open: add a new tag = append a TagDef to TAG_DEFS.
 * Detection is purely UI-time — no data is written back to the lead.
 */

export type TagKey =
  | "RDI"
  | "RDY"
  | "Schůzka"
  | "Callback"
  | "Nezvedá"
  | "Zavolat později"
  | "Nemá zájem"
  | "Zájem"
  | "Rozjednané"
  | "Ještě se ozvat";

export interface TagDef {
  key: TagKey;
  label: string;
  /** Higher wins when multiple tags match. */
  priority: number;
  patterns: RegExp[];
  /** Pill classes — high-contrast badge in the Status Tag column. */
  badge: string;
  /** Optional glow shadow (extra emphasis). */
  glow?: string;
  /** Soft, transparent row tint applied across the whole row. */
  rowTint?: string;
}

export const TAG_DEFS: TagDef[] = [
  {
    key: "Schůzka",
    label: "Schůzka",
    priority: 100,
    patterns: [/sch[uů]zk/i, /\bmeeting\b/i],
    badge: "bg-emerald-500 text-white",
    rowTint: "bg-emerald-50/80",
  },
  {
    key: "RDY",
    label: "RDY",
    priority: 90,
    patterns: [
      /\bRDY\b/i,
      /pos[lL][aá]no\s*RDY/i,
      /odes[lL][aá]no\s*RDY/i,
    ],
    badge: "bg-sky-500 text-white",
    rowTint: "bg-sky-50/80",
  },
  {
    key: "RDI",
    label: "RDI",
    priority: 80,
    patterns: [/\bRDI\b/i],
    badge: "bg-purple-600 text-white",
    glow: "shadow-[0_0_14px_rgba(147,51,234,0.55)] ring-1 ring-purple-300/60",
    rowTint: "bg-purple-50/70",
  },
  {
    key: "Callback",
    label: "Callback",
    priority: 70,
    patterns: [/\bcall[\s-]?back\b/i, /\bcb\b/i],
    badge: "bg-orange-500 text-white",
    rowTint: "bg-orange-50/70",
  },
  {
    key: "Zavolat později",
    label: "Zavolat později",
    priority: 60,
    patterns: [
      /zavolat\s*pozd[eě]ji/i,
      /pozd[eě]ji\s*zavolat/i,
      /\blater\b/i,
    ],
    badge: "bg-amber-400 text-white",
    rowTint: "bg-amber-50/60",
  },
  {
    key: "Nezvedá",
    label: "Nezvedá",
    priority: 50,
    patterns: [/nezved[aá]/i, /\bnezvedl/i, /neber[ou]/i, /no\s+answer/i],
    badge: "bg-slate-400 text-white",
    rowTint: "bg-slate-50/80",
  },
  {
    key: "Nemá zájem",
    label: "Nemá zájem",
    priority: 40,
    patterns: [
      /odm[ií]tn/i,
      /nen[ií]\s*z[aá]jem/i,
      /\bnez[aá]jem\b/i,
      /nem[aá]\s*z[aá]jem/i,
      /not\s*interested/i,
      /\brejected\b/i,
    ],
    badge: "bg-rose-500 text-white",
    rowTint: "bg-rose-50/70",
  },
  {
    key: "Zájem",
    label: "Zájem",
    priority: 95,
    patterns: [/m[aá]\s*z[aá]jem/i, /\bz[aá]jem\b/i, /interested/i],
    badge: "bg-blue-500 text-white",
    rowTint: "bg-blue-50/70",
  },
  {
    key: "Rozjednané",
    label: "Rozjednané",
    priority: 75,
    patterns: [/rozjedn[aá]/i, /jedn[aá]me/i, /\bin\s*progress\b/i],
    badge: "bg-indigo-500 text-white",
    rowTint: "bg-indigo-50/70",
  },
  {
    key: "Ještě se ozvat",
    label: "Ještě se ozvat",
    priority: 55,
    patterns: [/je[sš]t[eě]\s*se\s*ozvat/i, /ozvat\s*se/i],
    badge: "bg-teal-500 text-white",
    rowTint: "bg-teal-50/70",
  },
];

const SORTED_DEFS = [...TAG_DEFS].sort((a, b) => b.priority - a.priority);

export function detectTag(text?: string | null): TagDef | null {
  if (!text) return null;
  for (const def of SORTED_DEFS) {
    if (def.patterns.some((p) => p.test(text))) return def;
  }
  return null;
}

export function tagByKey(key?: string | null): TagDef | null {
  if (!key) return null;
  return TAG_DEFS.find((t) => t.key === key) ?? null;
}

/** Resolved tag for a lead: manual override wins over notes-detection. */
export function getLeadTag(lead: {
  notes?: string | null;
  statusTagOverride?: string | null;
}): TagDef | null {
  if (lead.statusTagOverride) return tagByKey(lead.statusTagOverride);
  return detectTag(lead.notes);
}
