import { DayMetric, Habit, Lead, Note, Task } from "@/types";
import {
  avg,
  computeKpis,
  currentStreak,
  habitScoreForDate,
  lastNDays,
  sum,
} from "@/lib/analytics";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { formatDate, formatNumber, todayISO } from "@/lib/utils";

export interface Snapshot {
  leads: Lead[];
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  metrics: DayMetric[];
}

/** Vygeneruje denní AI shrnutí ze sledované aktivity. */
export function generateDailySummary(s: Snapshot): {
  headline: string;
  bullets: string[];
  focus: string;
} {
  const kpis = computeKpis(s.metrics, s.leads, s.tasks, s.habits);
  const last7 = lastNDays(s.metrics, 7);
  const prev7 = s.metrics.slice(-14, -7);
  const calls7 = sum(last7.map((m) => m.calls));
  const callsPrev7 = sum(prev7.map((m) => m.calls)) || 1;
  const callsDelta = Math.round(((calls7 - callsPrev7) / callsPrev7) * 100);
  const openTasks = s.tasks.filter((t) => t.status !== "Done");
  const overdue = openTasks.filter((t) => t.due && t.due < todayISO());
  const dueToday = openTasks.filter((t) => t.due === todayISO());
  const followups = s.leads.filter(
    (l) => l.nextFollowUp && l.nextFollowUp <= todayISO(),
  );
  const hotLeads = s.leads.filter(
    (l) => l.priority === "Urgent" && l.status !== "Won" && l.status !== "Lost",
  );

  const headline =
    kpis.habitScore >= 70 && overdue.length === 0
      ? "Dnes jedeš na vysoké úrovni."
      : overdue.length > 2
        ? "Pár věcí ti uteklo — pojď to dnes utáhnout."
        : "Solidní rozjezd. Tady přidej.";

  const bullets: string[] = [];
  bullets.push(
    `📞 **${kpis.callsToday} hovorů** dnes; ${formatNumber(calls7)} za posledních 7 dní (${callsDelta >= 0 ? "+" : ""}${callsDelta}% oproti minulému týdnu).`,
  );
  bullets.push(
    `📅 **${kpis.meetingsBooked} schůzek** za 30 dní · konverze hovor→schůzka **${kpis.conversionRate.toFixed(1)}%**.`,
  );
  if (followups.length)
    bullets.push(
      `🔁 **${followups.length} follow-up${followups.length > 1 ? (followups.length < 5 ? "y" : "ů") : ""}** k vyřízení — vč. ${followups
        .slice(0, 2)
        .map((l) => l.company)
        .join(", ")}.`,
    );
  bullets.push(
    `✅ **${dueToday.length} úkol${dueToday.length === 1 ? "" : dueToday.length < 5 ? "y" : "ů"}** s termínem dnes` +
      (overdue.length ? `, **${overdue.length} po termínu**.` : "."),
  );
  bullets.push(
    `🔥 Skóre návyků **${kpis.habitScore}%**, **${kpis.focusHours}h** soustředění.`,
  );

  let focus = "Ochraň si 90minutový blok hovorů dopoledne.";
  if (hotLeads.length)
    focus = `Prioritně ${hotLeads[0].company} — má urgentní prioritu a stále je otevřený.`;
  else if (overdue.length)
    focus = `Nejprve uklidi ${overdue.length} úkol${overdue.length === 1 ? "" : overdue.length < 5 ? "y" : "ů"} po termínu, pak volej.`;
  else if (followups.length)
    focus = `Projeď ${followups.length} follow-upů ještě dopoledne, dokud je zájem teplý.`;

  return { headline, bullets, focus };
}

const fmtList = (arr: string[]) =>
  arr.length ? arr.map((x) => `• ${x}`).join("\n") : "• (nic)";

/** Lehké, deterministické Q&A nad tvými vlastními daty. */
export function answerQuery(qRaw: string, s: Snapshot): string {
  const q = qRaw.toLowerCase().trim();
  const kpis = computeKpis(s.metrics, s.leads, s.tasks, s.habits);
  const active = s.leads.filter(
    (l) => l.status !== "Won" && l.status !== "Lost",
  );

  const has = (...words: string[]) => words.some((w) => q.includes(w));

  // Leady
  if (
    has("lead", "leady", "pipeline", "prospekt", "obchod", "firma", "firmy")
  ) {
    if (has("urgent", "horký", "horké", "priorit", "důležit")) {
      const hot = s.leads
        .filter((l) => l.priority === "Urgent" || l.priority === "High")
        .filter((l) => l.status !== "Won" && l.status !== "Lost")
        .slice(0, 8);
      return `Máš **${hot.length} otevřených leadů s vysokou prioritou**:\n${fmtList(
        hot.map(
          (l) =>
            `${l.company} — ${STATUS_LABEL[l.status]} · ${PRIORITY_LABEL[l.priority]}`,
        ),
      )}`;
    }
    if (has("follow", "follow-up", "dnes", "termín")) {
      const f = s.leads.filter(
        (l) => l.nextFollowUp && l.nextFollowUp <= todayISO(),
      );
      return `**${f.length} follow-upů** je dnes nebo po termínu:\n${fmtList(
        f.map((l) => `${l.company} — termín ${formatDate(l.nextFollowUp)}`),
      )}`;
    }
    if (has("vyhrál", "vyhrané", "won", "uzavřel", "uzavřené")) {
      const won = s.leads.filter((l) => l.status === "Won");
      return `Vyhrál jsi **${won.length} obchod${won.length === 1 ? "" : won.length < 5 ? "y" : "ů"}**: ${won.map((l) => l.company).join(", ") || "zatím žádný"}.`;
    }
    const byStatus: Record<string, number> = {};
    s.leads.forEach(
      (l) =>
        (byStatus[STATUS_LABEL[l.status]] =
          (byStatus[STATUS_LABEL[l.status]] || 0) + 1),
    );
    return `Přehled pipeline — **celkem ${s.leads.length} leadů, ${active.length} aktivních**:\n${fmtList(
      Object.entries(byStatus).map(([k, v]) => `${k}: ${v}`),
    )}\n\nTop otevřené účty: ${active
      .slice(0, 5)
      .map((l) => l.company)
      .join(", ") || "—"}.`;
  }

  // Hovory / konverze / výkon
  if (
    has(
      "hovor",
      "hovory",
      "volání",
      "konverz",
      "schůzk",
      "výkon",
      "metrik",
      "performance",
    )
  ) {
    const last30 = lastNDays(s.metrics, 30);
    const calls = sum(last30.map((m) => m.calls));
    const meetings = sum(last30.map((m) => m.meetings));
    const bestDay = [...last30].sort((a, b) => b.calls - a.calls)[0];
    return [
      `**Posledních 30 dní:** ${formatNumber(calls)} hovorů, ${meetings} schůzek.`,
      `Konverze hovor→schůzka je **${kpis.conversionRate.toFixed(1)}%**.`,
      `Nejlepší den byl **${formatDate(bestDay?.date)}** s ${bestDay?.calls} hovory.`,
      `Denní průměr: **${Math.round(avg(last30.map((m) => m.calls)))} hovorů**, dnes ${kpis.focusHours}h soustředění.`,
    ].join("\n");
  }

  // Úkoly
  if (has("úkol", "úkoly", "todo", "plán", "dnes mám")) {
    const open = s.tasks.filter((t) => t.status !== "Done");
    const overdue = open.filter((t) => t.due && t.due < todayISO());
    const today = open.filter((t) => t.due === todayISO());
    const sorted = [...open].sort(
      (a, b) =>
        ["Urgent", "High", "Medium", "Low"].indexOf(a.priority) -
        ["Urgent", "High", "Medium", "Low"].indexOf(b.priority),
    );
    return [
      `Máš **${open.length} otevřených úkolů** — ${today.length} dnes, ${overdue.length} po termínu.`,
      "",
      "Doporučené pořadí:",
      fmtList(
        sorted
          .slice(0, 5)
          .map((t) => `${t.title} (${PRIORITY_LABEL[t.priority]})`),
      ),
    ].join("\n");
  }

  // Návyky
  if (has("návyk", "návyky", "streak", "rutina", "konzisten")) {
    const lines = s.habits
      .map((h) => `${h.emoji} ${h.name}: streak ${currentStreak(h)} dní`)
      .slice(0, 8);
    return `Dnešní skóre návyků je **${habitScoreForDate(s.habits, todayISO())}%**.\n${fmtList(lines)}`;
  }

  // Poznámky
  if (has("poznám", "playbook", "skript", "napsal")) {
    return `Máš **${s.notes.length} poznámek**. Připnuté: ${
      s.notes
        .filter((n) => n.pinned)
        .map((n) => n.title)
        .join(", ") || "žádné"
    }.`;
  }

  // Shrnutí / jak se mi daří
  if (
    has(
      "shrnutí",
      "shrn",
      "přehled",
      "jak se mi daří",
      "stav",
      "dnes",
      "summary",
    )
  ) {
    const sm = generateDailySummary(s);
    return `**${sm.headline}**\n\n${sm.bullets.join("\n")}\n\n🎯 ${sm.focus}`;
  }

  // Fallback
  return [
    "Můžu odpovídat na otázky o tvých leadech, hovorech, úkolech, návycích a výkonu. Zkus:",
    "• *Které leady potřebují dnes follow-up?*",
    "• *Jaká je moje konverze hovor→schůzka?*",
    "• *Co mám dělat dnes jako první?*",
    "• *Jak na tom jsou moje streaky?*",
    "",
    `Rychlý snapshot: **${kpis.callsToday} hovorů dnes**, **${active.length} aktivních leadů**, skóre návyků **${kpis.habitScore}%**.`,
  ].join("\n");
}

export const SUGGESTED_PROMPTS = [
  "Na co se mám dnes soustředit?",
  "Které leady potřebují follow-up?",
  "Jaká je moje konverze hovor→schůzka?",
  "Ukaž nejvíc prioritní otevřené obchody",
  "Jak na tom jsou moje streaky?",
  "Shrň mi posledních 30 dní",
];
