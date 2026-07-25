import { Priority } from "@/types";
import { todayISO } from "@/lib/utils";

export type IntentAction =
  | "task"
  | "habit"
  | "note"
  | "lead"
  | "completeTask"
  | "query"
  | "unknown";

export interface ParsedIntent {
  action: IntentAction;
  data: any;
  /** Human-readable confirmation/explanation in Czech. */
  echo: string;
}

/* ----------------------------- helpers ----------------------------- */

const WEEKDAYS = [
  "neděle",
  "pondělí",
  "úterý",
  "středa",
  "čtvrtek",
  "pátek",
  "sobota",
];

function isoFromDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, n: number) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

function nextWeekdayISO(target: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cur = today.getDay();
  let diff = (target - cur + 7) % 7;
  if (diff === 0) diff = 7;
  return isoFromDate(addDays(today, diff));
}

function matchWeekday(s: string): number | null {
  const text = s.toLowerCase();
  const patterns = [
    [/\bneděl[ieě]?\b/, 0],
    [/\bpondělí?\b/, 1],
    [/\búter[ýé]?\b/, 2],
    [/\bstředa?u?\b/, 3],
    [/\bčtvrt[ekoa]?\b/, 4],
    [/\bpát[ekoa]?\b/, 5],
    [/\bsobot[ua]?\b/, 6],
  ] as const;
  for (const [re, idx] of patterns) if (re.test(text)) return idx;
  return null;
}

function parseDue(s: string): { due: string | null; raw: string } {
  if (/\b(dnes|today)\b/i.test(s)) return { due: todayISO(), raw: "dnes" };
  if (/\bzítra\b/i.test(s) || /\bzitra\b/i.test(s))
    return { due: isoFromDate(addDays(new Date(), 1)), raw: "zítra" };
  if (/\bpozítří\b/i.test(s) || /\bpozitri\b/i.test(s))
    return { due: isoFromDate(addDays(new Date(), 2)), raw: "pozítří" };

  const inDays = s.match(/\bza\s+(\d+)\s+(dn[íů]|den|dn[yi])\b/i);
  if (inDays)
    return {
      due: isoFromDate(addDays(new Date(), Number(inDays[1]))),
      raw: `za ${inDays[1]} ${inDays[2]}`,
    };

  const inWeeks = s.match(/\bza\s+(\d+)\s+(týden|týdny|týdnů|tyden|tydny|tydnu)\b/i);
  if (inWeeks)
    return {
      due: isoFromDate(addDays(new Date(), Number(inWeeks[1]) * 7)),
      raw: `za ${inWeeks[1]} týdnů`,
    };

  if (/\bza\s+týden\b/i.test(s))
    return { due: isoFromDate(addDays(new Date(), 7)), raw: "za týden" };

  const weekday = matchWeekday(s);
  if (weekday !== null)
    return { due: nextWeekdayISO(weekday), raw: WEEKDAYS[weekday] };

  const date = s.match(/\b(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4})?\b/);
  if (date) {
    const dd = Number(date[1]);
    const mm = Number(date[2]);
    const yyyy = date[3] ? Number(date[3]) : new Date().getFullYear();
    return {
      due: `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`,
      raw: `${dd}.${mm}.${yyyy}`,
    };
  }

  return { due: null, raw: "" };
}

function parsePriority(s: string): Priority {
  if (/\b(urgentn[íě]|urgent|hořící|hori[cv]i)\b/i.test(s)) return "Urgent";
  if (/\b(vysok[áé]\s*priorit|vysok[áé]|high|důležit[éá]?)\b/i.test(s)) return "High";
  if (/\b(níz[káé]|nizk[aé]|low|drobn|nedůležit)\b/i.test(s)) return "Low";
  return "Medium";
}

/** Strip date/priority tokens so the remainder is just the task title. */
function stripMeta(s: string): string {
  return s
    .replace(/\b(urgentn[íě]|urgent|hořící|hori[cv]i)\b/gi, "")
    .replace(/\b(vysok[áé]\s*priorita|vysok[áé]|high|důležit[éá]?)\b/gi, "")
    .replace(/\b(níz[káé]\s*priorita|níz[káé]|nizk[aé]|low|drobn)\b/gi, "")
    .replace(/\bdnes\b/gi, "")
    .replace(/\bzítra\b/gi, "")
    .replace(/\bzitra\b/gi, "")
    .replace(/\bpozítří\b/gi, "")
    .replace(/\bpozitri\b/gi, "")
    .replace(/\bza\s+\d+\s+(dn[íů]|den|dn[yi]|týden|týdny|týdnů|tyden|tydny|tydnu)\b/gi, "")
    .replace(/\bza\s+týden\b/gi, "")
    .replace(/\b(neděle|pondělí|úterý|středa|čtvrtek|pátek|sobota)\w*\b/gi, "")
    .replace(/\b\d{1,2}\.\s*\d{1,2}\.?\s*\d{0,4}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[-,:;.\s]+|[-,:;.\s]+$/g, "");
}

function parseCadence(s: string): number {
  if (/\b(denně|denn[eě]|každ[ýé]\s*den|daily|every\s*day)\b/i.test(s)) return 7;
  const m = s.match(/\b(\d+)\s*(?:x|×|kr[áa]t)\s*(?:týdně|tydne|t[yý]dn[ěe]|week)/i);
  if (m) return Math.min(7, Math.max(1, Number(m[1])));
  return 5;
}

function stripCadence(s: string): string {
  return s
    .replace(/\b(denně|denn[eě]|každ[ýé]\s*den|daily|every\s*day)\b/gi, "")
    .replace(/\b\d+\s*(?:x|×|kr[áa]t)\s*(?:týdně|tydne|t[yý]dn[ěe]|week)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ----------------------------- main parser ----------------------------- */

export function parseCommand(input: string): ParsedIntent {
  const raw = input.trim();
  if (!raw)
    return {
      action: "unknown",
      data: null,
      echo: "Prázdný příkaz.",
    };

  // Mark task complete: "X je hotov[é]", "smaž úkol X", "dokonči X"
  const completeMatch = raw.match(
    /^(?:dokonči|hotov[oýáé]|udělal[oý]|smaž\s+úkol|done)\s+(.+)$/i,
  ) ?? raw.match(/^(.+?)\s+(?:je\s+)?hotov[oýáé]$/i);
  if (completeMatch) {
    const fragment = completeMatch[1].trim();
    return {
      action: "completeTask",
      data: { titleFragment: fragment },
      echo: `Označit „${fragment}" jako hotové`,
    };
  }

  // TASK
  if (
    /^(vytvoř|vytvor|přidej|pridej|udělej|udelej|nov[ýáé]|nasaď|nasad)?\s*úkol\s+/i.test(raw) ||
    /^úkol\s+/i.test(raw) ||
    /^todo\s+/i.test(raw)
  ) {
    const rest = raw
      .replace(/^(vytvoř|vytvor|přidej|pridej|udělej|udelej|nov[ýáé]|nasaď|nasad)?\s*(úkol|todo)\s+/i, "")
      .trim();
    return makeTask(rest);
  }

  // HABIT
  if (
    /^(přidej|pridej|nov[ýáé]|trackuj|sleduj|track)\s+návyk\s+/i.test(raw) ||
    /^návyk\s+/i.test(raw) ||
    /^(trackuj|sleduj)\s+/i.test(raw)
  ) {
    const rest = raw
      .replace(/^(přidej|pridej|nov[ýáé]|trackuj|sleduj|track)\s+(návyk\s+)?/i, "")
      .replace(/^návyk\s+/i, "")
      .trim();
    const cadence = parseCadence(rest);
    const name = stripCadence(rest) || "Nový návyk";
    return {
      action: "habit",
      data: { name, cadenceTarget: cadence, emoji: "✅" },
      echo: `Návyk „${name}" (${cadence}×/týden)`,
    };
  }

  // NOTE
  if (/^(poznámk[au]|poznamk[au]|zapiš|zapis|zapamatuj|note)\s*(si\s+)?:?\s*/i.test(raw)) {
    const rest = raw
      .replace(/^(poznámk[au]|poznamk[au]|zapiš|zapis|zapamatuj|note)\s*(si\s+)?:?\s*/i, "")
      .trim();
    const firstLine = rest.split(/[.\n]/)[0].trim();
    const title = firstLine.slice(0, 60) || "Bez názvu";
    const body = rest;
    return {
      action: "note",
      data: { title, body, folder: "Hlasové" },
      echo: `Poznámka „${title}"`,
    };
  }

  // LEAD
  if (/^(přidej|pridej|nov[ýáé])\s+lead\s+/i.test(raw) || /^lead\s+/i.test(raw)) {
    const rest = raw
      .replace(/^(přidej|pridej|nov[ýáé])?\s*lead\s+/i, "")
      .trim();
    const email = rest.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0];
    const url = rest.match(/(https?:\/\/[\w./-]+|www\.[\w./-]+|[\w-]+\.(cz|com|sk|eu))/i)?.[0];
    const company = rest.replace(email ?? "", "").replace(url ?? "", "").trim() || email || url || rest;
    return {
      action: "lead",
      data: { company, email, website: url },
      echo: `Lead „${company}"`,
    };
  }

  // Informational queries
  if (/(kolik|co\s+m[aá]m|moje|jak\s+jdou|streak)/i.test(raw)) {
    return {
      action: "query",
      data: { question: raw },
      echo: "Otevírám AI asistenta s dotazem.",
    };
  }

  // Last resort: if it starts with a verb-like fragment treat as task
  if (raw.length > 0 && raw.length < 140) {
    return makeTask(raw);
  }

  return {
    action: "unknown",
    data: null,
    echo: `Nerozumím. Zkus např. „vytvoř úkol zavolat Petrovi zítra", „přidej návyk meditace 5x týdně", „poznámka: …", „lead Decathlon".`,
  };
}

function makeTask(rest: string): ParsedIntent {
  const { due, raw: dueRaw } = parseDue(rest);
  const priority = parsePriority(rest);
  const title = stripMeta(rest) || "Nový úkol";
  return {
    action: "task",
    data: {
      title,
      due: due ?? todayISO(),
      priority,
      estimateMins: 30,
    },
    echo: [
      `Úkol „${title}"`,
      dueRaw ? `· ${dueRaw}` : null,
      priority !== "Medium" ? `· priorita ${priority}` : null,
    ]
      .filter(Boolean)
      .join(" "),
  };
}
