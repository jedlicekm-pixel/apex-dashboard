import {
  DayMetric,
  Habit,
  Lead,
  LeadStatus,
  Note,
  Priority,
  Task,
} from "@/types";
import { isoDaysAgo, seededRandom, uid } from "@/lib/utils";

export const OWNER = "Matěj Moucha";
const TEAM = [OWNER, "Eva Dvořáková", "Tomáš Král"];

const STATUSES: LeadStatus[] = [
  "New",
  "Contacted",
  "Follow-up",
  "Meeting",
  "Won",
  "Lost",
];
const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Urgent"];

/** Real leads sourced from "testovaci sheet.xlsx" — Czech e-commerce stores. */
const RAW: [string, string, string][] = [
  ["Onlineshop", "https://www.onlineshop.cz/", "praha@onlineshop.cz"],
  ["Mobil Pohotovost", "https://www.mp.cz/", "info@mp.cz"],
  ["Euroking", "https://www.euroking.cz/", "info@euroking.cz"],
  ["K24", "https://www.k24.cz/", "obchod@k24.cz"],
  ["iMobily", "https://www.imobily.eu/", "info@imobily.eu"],
  ["AB Com", "https://www.ab-com.cz/", "info@ab-com.cz"],
  ["Kamody", "https://www.kamody.cz/", "info@kamody.cz"],
  ["Decathlon", "https://www.decathlon.cz/", "onlineshop@decathlon.cz"],
  ["Supertip", "https://www.supertip.cz/", "obchod@supertip.cz"],
  ["Suntech", "https://www.suntech.cz/", "obchod@suntech.cz"],
  ["Hornbach", "https://www.hornbach.cz/", "onlineshop@hornbach.cz"],
  ["BScom", "https://www.bscom.cz/", "info@bscom.cz"],
  ["Pneuprodejna", "https://www.pneuprodejna.cz/", "info@pneuprodejna.cz"],
  ["Vivantis", "https://www.vivantis.cz/", "info@vivantis.cz"],
  ["Softcom", "https://www.softcom.cz", "eshop@softcom.cz"],
  ["Brněnská lékárna", "https://www.brnenskalekarna.cz/", "info@brnenskalekarna.cz"],
  ["Prodej parfémů", "https://www.prodejparfemu.cz/", "info@prodejparfemu.cz"],
  ["Expert", "https://www.expert.cz/", "info@expert.cz"],
  ["ExaSoft", "https://www.exasoft.cz/", "eshop@exasoft.cz"],
  ["Nejlevnější knihy", "https://www.nejlevnejsi-knihy.cz/", "eshop@nejlevnejsi-knihy.cz"],
  ["Mironet", "https://www.mironet.cz/", "obchod@mironet.cz"],
  ["TS Bohemia", "https://www.tsbohemia.cz/", "info@tsbohemia.cz"],
  ["Sportisimo", "https://www.sportisimo.cz/", "info@sportisimo.cz"],
  ["Mall", "https://allegro.cz/obchod/mall-cz", ""],
  ["4Camping", "https://www.4camping.cz/", "info@4camping.cz"],
  ["Eberry", "https://www.eberry.cz/", "info@eberry.cz"],
  ["Benu lékárna", "https://www.benu.cz/", "info@benu.cz"],
  ["Lékárna", "https://www.lekarna.cz/", "info@lekarna.cz"],
  ["CZC", "https://allegro.cz/obchod/czc-cz", ""],
  ["Bauhaus", "https://www.bauhaus.cz/", "info@bauhaus.cz"],
];

const TAG_POOL = [
  "ecommerce",
  "retail",
  "electronics",
  "pharma",
  "sport",
  "diy",
  "books",
  "high-value",
  "inbound",
  "referral",
];

function phoneFor(rand: () => number) {
  const seg = () => String(100 + Math.floor(rand() * 900));
  return `+420 ${seg()} ${seg()} ${seg()}`;
}

export function buildSeedLeads(): Lead[] {
  return RAW.map(([company, website, email], i) => {
    const rand = seededRandom(i * 97 + 13);
    const status = STATUSES[Math.floor(rand() * STATUSES.length)];
    const priority = PRIORITIES[Math.floor(rand() * PRIORITIES.length)];
    const contacted = status !== "New";
    const lastContact = contacted ? isoDaysAgo(Math.floor(rand() * 25) + 1) : null;
    const hasFollow = ["Contacted", "Follow-up", "Meeting"].includes(status);
    const nextFollowUp = hasFollow
      ? isoDaysAgo(-(Math.floor(rand() * 12) + 1))
      : null;
    const tagCount = 1 + Math.floor(rand() * 2);
    const tags = Array.from({ length: tagCount }).map(
      () => TAG_POOL[Math.floor(rand() * TAG_POOL.length)],
    );

    const activity = [];
    if (contacted) {
      activity.push({
        id: uid("act"),
        type: "call" as const,
        text: `Discovery call with ${company}. Walked through pain points around online conversion.`,
        at: new Date(isoDaysAgo(Math.floor(rand() * 20) + 2)).toISOString(),
      });
    }
    if (status === "Meeting" || status === "Won") {
      activity.push({
        id: uid("act"),
        type: "meeting" as const,
        text: "Booked a strategy session to scope the engagement.",
        at: new Date(isoDaysAgo(Math.floor(rand() * 8) + 1)).toISOString(),
      });
    }
    if (email) {
      activity.push({
        id: uid("act"),
        type: "email" as const,
        text: `Sent intro deck to ${email}.`,
        at: new Date(isoDaysAgo(Math.floor(rand() * 15) + 1)).toISOString(),
      });
    }

    return {
      id: uid("lead"),
      company,
      website,
      phone: phoneFor(rand),
      email,
      status,
      priority,
      notes:
        status === "Won"
          ? "Signed. Onboarding kickoff scheduled."
          : status === "Lost"
            ? "Went with an in-house team for now. Revisit next quarter."
            : "",
      lastContact,
      nextFollowUp,
      owner: TEAM[Math.floor(rand() * (i % 5 === 0 ? TEAM.length : 1))],
      tags: Array.from(new Set(tags)),
      activity: activity.sort((a, b) => (a.at < b.at ? 1 : -1)),
      createdAt: new Date(isoDaysAgo(Math.floor(rand() * 60) + 5)).toISOString(),
    };
  });
}

export function buildSeedTasks(): Task[] {
  const base: Omit<Task, "id" | "createdAt">[] = [
    { title: "Call back Sportisimo procurement lead", status: "Todo", priority: "Urgent", due: isoDaysAgo(0), estimateMins: 20 },
    { title: "Prepare proposal deck for Hornbach", status: "In Progress", priority: "High", due: isoDaysAgo(-1), estimateMins: 90 },
    { title: "Send pricing sheet to Decathlon", status: "Todo", priority: "High", due: isoDaysAgo(0), estimateMins: 15 },
    { title: "Follow up with Mironet (no reply x2)", status: "Todo", priority: "Medium", due: isoDaysAgo(-2), estimateMins: 10 },
    { title: "Weekly pipeline review", status: "Todo", priority: "Medium", due: isoDaysAgo(-3), estimateMins: 45 },
    { title: "Refine cold call script v3", status: "In Progress", priority: "Medium", due: isoDaysAgo(-4), estimateMins: 60 },
    { title: "Research Vivantis decision makers", status: "Todo", priority: "Low", due: isoDaysAgo(-5), estimateMins: 30 },
    { title: "Log yesterday's calls in CRM", status: "Done", priority: "Low", due: isoDaysAgo(1), estimateMins: 15 },
    { title: "Book demo with TS Bohemia", status: "Done", priority: "High", due: isoDaysAgo(1), estimateMins: 20 },
    { title: "Inbox zero before noon", status: "Done", priority: "Medium", due: isoDaysAgo(0), estimateMins: 25 },
  ];
  return base.map((t, i) => ({
    ...t,
    id: uid("task"),
    createdAt: new Date(isoDaysAgo(7 - (i % 7))).toISOString(),
    completedAt: t.status === "Done" ? new Date(isoDaysAgo(i % 3)).toISOString() : null,
  }));
}

const HABIT_DEFS: Omit<Habit, "id" | "log" | "createdAt">[] = [
  { name: "100 cold calls", emoji: "📞", color: "245 80% 66%", cadenceTarget: 5 },
  { name: "Deep work block", emoji: "🧠", color: "152 58% 48%", cadenceTarget: 6 },
  { name: "Morning workout", emoji: "🏋️", color: "38 95% 58%", cadenceTarget: 4 },
  { name: "Read 30 min", emoji: "📚", color: "280 70% 68%", cadenceTarget: 7 },
  { name: "No phone before 9am", emoji: "🌅", color: "190 80% 55%", cadenceTarget: 7 },
];

export function buildSeedHabits(): Habit[] {
  return HABIT_DEFS.map((h, i) => {
    const rand = seededRandom(i * 31 + 7);
    const log: Record<string, boolean> = {};
    for (let d = 0; d < 365; d++) {
      const day = isoDaysAgo(d);
      const dow = new Date(day).getDay();
      const weekendPenalty = dow === 0 || dow === 6 ? 0.35 : 0;
      const recencyBoost = d < 30 ? 0.15 : 0;
      const p = 0.55 + recencyBoost - weekendPenalty + (h.cadenceTarget / 7) * 0.2;
      if (rand() < p) log[day] = true;
    }
    return {
      ...h,
      id: uid("habit"),
      log,
      createdAt: new Date(isoDaysAgo(365)).toISOString(),
    };
  });
}

export function buildSeedNotes(): Note[] {
  const now = new Date().toISOString();
  return [
    {
      id: uid("note"),
      title: "Cold call opener that converts",
      folder: "Playbooks",
      tags: ["sales", "scripts"],
      pinned: true,
      body: `## The 10-second opener\n\n> "Hi {name}, this is Matej. I'll be quick — I help Czech e-shops like **{company}** lift online conversion without touching their stack. Did I catch you at an okay moment?"\n\n- **Pattern interrupt** beats a pitch every time\n- Ask for *permission*, not for the meeting\n- If "no" → "Totally fair, when's better — morning or afternoon?"\n\n### Objection: "Send me an email"\n1. Agree instantly\n2. "Happy to — so I send the *right* thing, what's the one metric you'd most want to move?"`,
      updatedAt: now,
      createdAt: isoDaysAgo(20) + "T09:00:00.000Z",
    },
    {
      id: uid("note"),
      title: "Q2 pipeline targets",
      folder: "Planning",
      tags: ["okr", "goals"],
      pinned: false,
      body: `## Targets\n\n| Metric | Target | Pace |\n| --- | --- | --- |\n| Calls / day | 80 | on track |\n| Meetings / wk | 12 | behind |\n| Win rate | 22% | ahead |\n\n**Focus:** book more meetings — top of funnel is healthy, conversion to meeting is the bottleneck.`,
      updatedAt: now,
      createdAt: isoDaysAgo(12) + "T11:30:00.000Z",
    },
    {
      id: uid("note"),
      title: "Decathlon — account notes",
      folder: "Accounts",
      tags: ["enterprise"],
      pinned: false,
      body: `- Large account, multi-stakeholder\n- Procurement gatekeeps — find the *growth* owner instead\n- They care about omni-channel, not pure online\n- Next action: warm intro via referral`,
      updatedAt: now,
      createdAt: isoDaysAgo(5) + "T15:10:00.000Z",
    },
    {
      id: uid("note"),
      title: "Daily operating rhythm",
      folder: "Systems",
      tags: ["habits", "focus"],
      pinned: true,
      body: `### Morning\n- [ ] No phone before 9\n- [ ] Plan top 3 in Tasks\n- [ ] First call block 9:30–11:00\n\n### Afternoon\n- [ ] Deep work 14:00–16:00\n- [ ] Follow-ups + CRM hygiene\n\n_Energy management > time management._`,
      updatedAt: now,
      createdAt: isoDaysAgo(2) + "T08:00:00.000Z",
    },
  ];
}

export function buildSeedMetrics(days = 120): DayMetric[] {
  const out: DayMetric[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const date = isoDaysAgo(d);
    const dow = new Date(date).getDay();
    const rand = seededRandom(d * 17 + 3);
    const weekend = dow === 0 || dow === 6;
    const trend = 1 + (days - d) / (days * 2.2); // gentle upward trend
    const calls = weekend
      ? Math.floor(rand() * 18)
      : Math.floor((45 + rand() * 55) * trend);
    const meetings = weekend ? 0 : Math.floor(rand() * 4 + (calls > 70 ? 2 : 0));
    const emails = weekend
      ? Math.floor(rand() * 8)
      : Math.floor(20 + rand() * 40);
    const tasksCompleted = weekend
      ? Math.floor(rand() * 3)
      : Math.floor(4 + rand() * 7);
    const focusHours = weekend
      ? Math.round(rand() * 2 * 10) / 10
      : Math.round((3 + rand() * 4) * 10) / 10;
    out.push({ date, calls, meetings, emails, tasksCompleted, focusHours });
  }
  return out;
}
