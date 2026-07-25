import type { Node, Edge } from "@xyflow/react";

export type StepKind = "start" | "action" | "decision" | "wait" | "end";

export interface StepDetail {
  why?: string;
  when?: string;
  contents?: string;
  kpi?: string;
  expected?: string;
}

export interface WorkflowNodeData {
  kind: StepKind;
  label: string;
  /** End-state label like MEETING BOOKED, NO RESPONSE. */
  status?: string;
  /** Status color: emerald / sky / amber / rose / slate / blue / purple. */
  tone?: "emerald" | "sky" | "amber" | "rose" | "slate" | "blue" | "purple";
  detail?: StepDetail;
  [key: string]: unknown; // satisfy ReactFlow's Node generic constraint
}

export interface OutreachWorkflow {
  id: string;
  name: string;
  description: string;
  icon: "phone" | "mail" | "linkedin" | "message" | "send";
  nodes: Node<WorkflowNodeData>[];
  edges: Edge[];
}

/* -------------------------- COLD CALL WORKFLOW -------------------------- */

const X = (col: number) => col * 280;
const Y = (row: number) => row * 130;

const COLD_CALL_NODES: Node<WorkflowNodeData>[] = [
  {
    id: "start",
    type: "step",
    position: { x: X(0), y: Y(0) },
    data: {
      kind: "start",
      label: "START",
      detail: {
        why: "Vstupní bod workflow.",
        when: "Při zahájení nového cold-call cyklu.",
      },
    },
  },
  {
    id: "cold-call",
    type: "step",
    position: { x: X(0), y: Y(1) },
    data: {
      kind: "action",
      label: "Cold Call",
      detail: {
        why: "První kontakt s firmou — najít rozhodovací osobu.",
        when: "9:30–11:30 a 14:00–16:00 (typicky nejvyšší pickup rate).",
        contents:
          "Skript v3 — pattern interrupt + otázka na povolení mluvit.",
        kpi: "≥ 80 hovorů/den, 30 % connect rate",
        expected: "Hovor přijat ⇒ Varianta 1 · Bez odpovědi ⇒ Varianta 4",
      },
    },
  },
  {
    id: "dec-pickup",
    type: "step",
    position: { x: X(0), y: Y(2) },
    data: {
      kind: "decision",
      label: "Dovolal jsem se?",
      detail: {
        why: "Rozhodovací bod podle toho, jestli se podařilo s někým spojit.",
      },
    },
  },

  /* ---- ANO větev: dovolal se ---- */
  {
    id: "support-recepce",
    type: "step",
    position: { x: X(-2), y: Y(3) },
    data: {
      kind: "action",
      label: "Dovolal jsem se na support / recepci",
      detail: {
        why: "Brána před majitelem. Cíl: získat kontakt nebo přepojení.",
        contents:
          "„Dobrý den, řeším pro {firma} jednu věc — můžete mě prosím spojit s majitelem?”",
        expected: "Předání kontaktu / přepojení / odmítnutí.",
      },
    },
  },
  {
    id: "dec-predan",
    type: "step",
    position: { x: X(-2), y: Y(4) },
    data: {
      kind: "decision",
      label: "Byl předán kontakt na majitele?",
    },
  },

  /* ---- ANO sub-větev: volání majiteli ---- */
  {
    id: "call-owner",
    type: "step",
    position: { x: X(-4), y: Y(5) },
    data: {
      kind: "action",
      label: "Volání majiteli",
      detail: {
        why: "Skutečný decision maker. Tady padá rozhodnutí.",
        contents: "Kvalifikační script + 3 hooks zaměřené na konverze.",
        kpi: "≥ 25 % → schůzka",
      },
    },
  },
  {
    id: "dec-owner-said",
    type: "step",
    position: { x: X(-4), y: Y(6) },
    data: {
      kind: "decision",
      label: "Co řekl majitel?",
    },
  },

  /* Varianta A — Pošlete email */
  {
    id: "send-email",
    type: "step",
    position: { x: X(-6), y: Y(7) },
    data: {
      kind: "action",
      label: "Poslat email",
      detail: {
        why: "Majitel chce vidět věci černé na bílém.",
        contents: "Šablona „Pitch po telefonu” — 1 paragraf + CTA na call.",
        when: "Do 1 hodiny po hovoru, dokud je čerstvý.",
        kpi: "Open rate ≥ 60 %",
      },
    },
  },
  {
    id: "wait-1",
    type: "step",
    position: { x: X(-6), y: Y(8) },
    data: {
      kind: "wait",
      label: "Čekat 2 dny",
      detail: { why: "Dát prostor přečtení a interní reflexi.", when: "48 hodin." },
    },
  },
  {
    id: "dec-reply-1",
    type: "step",
    position: { x: X(-6), y: Y(9) },
    data: { kind: "decision", label: "Odpověděl?" },
  },
  {
    id: "followup-1",
    type: "step",
    position: { x: X(-7), y: Y(10) },
    data: {
      kind: "action",
      label: "Follow-up #1",
      detail: {
        why: "60 % deals se uzavírá až po 2.+ follow-upu.",
        contents: "Krátký bump-mail + reframe value prop.",
        when: "Den po posledním kontaktu.",
      },
    },
  },
  {
    id: "wait-2",
    type: "step",
    position: { x: X(-7), y: Y(11) },
    data: { kind: "wait", label: "Čekat 3 dny" },
  },
  {
    id: "dec-reply-2",
    type: "step",
    position: { x: X(-7), y: Y(12) },
    data: { kind: "decision", label: "Odpověděl?" },
  },
  {
    id: "end-no-response",
    type: "step",
    position: { x: X(-7), y: Y(13) },
    data: {
      kind: "end",
      label: "Konec workflow",
      status: "NO RESPONSE",
      tone: "slate",
    },
  },

  /* Varianta B — Mám zájem */
  {
    id: "book-meeting",
    type: "step",
    position: { x: X(-4), y: Y(7) },
    data: {
      kind: "action",
      label: "Domluvit schůzku",
      detail: {
        why: "Nejteplejší okamžik. Není co čekat.",
        contents: "Navrhnout 2 termíny do 5 prac. dní.",
        kpi: "Booking rate ≥ 80 % po „Mám zájem”",
      },
    },
  },
  {
    id: "meeting-booked",
    type: "step",
    position: { x: X(-4), y: Y(8) },
    data: {
      kind: "action",
      label: "Meeting booked",
      detail: {
        why: "Hard commit. Předat do obchodního procesu.",
        expected: "Předáno do obchodu.",
      },
    },
  },
  {
    id: "end-meeting",
    type: "step",
    position: { x: X(-4), y: Y(9) },
    data: {
      kind: "end",
      label: "Přesun do obchodního procesu",
      status: "MEETING BOOKED",
      tone: "emerald",
    },
  },

  /* Varianta C — Nemám zájem */
  {
    id: "send-card",
    type: "step",
    position: { x: X(-2), y: Y(7) },
    data: {
      kind: "action",
      label: "Poslat vizitku",
      detail: {
        why: "I „ne” je touchpoint. Vizitka zůstává.",
      },
    },
  },
  {
    id: "send-info",
    type: "step",
    position: { x: X(-2), y: Y(8) },
    data: {
      kind: "action",
      label: "Poslat krátké info",
      detail: {
        why: "Lehký nudge — kdyby si to za půl roku rozmysleli.",
        contents: "1 odstavec + odkaz na case study.",
      },
    },
  },
  {
    id: "end-not-interested",
    type: "step",
    position: { x: X(-2), y: Y(9) },
    data: {
      kind: "end",
      label: "Konec workflow",
      status: "NOT INTERESTED",
      tone: "rose",
    },
  },

  /* Varianta D — Ozvěte se za 3 měsíce */
  {
    id: "schedule-reminder",
    type: "step",
    position: { x: X(0), y: Y(7) },
    data: {
      kind: "action",
      label: "Naplánovat reminder",
      detail: {
        why: "Nepoušť z dohledu. Reminder se sám připomene.",
        contents: "Task: „Cold call follow-up {firma}” za 3 měsíce.",
      },
    },
  },
  {
    id: "wait-3m",
    type: "step",
    position: { x: X(0), y: Y(8) },
    data: { kind: "wait", label: "Čekat 3 měsíce" },
  },
  {
    id: "recall",
    type: "step",
    position: { x: X(0), y: Y(9) },
    data: {
      kind: "action",
      label: "Nový cold call",
      detail: { why: "Cyklus se opakuje s aktuálnějším pretextem." },
    },
  },
  {
    id: "end-callback-3m",
    type: "step",
    position: { x: X(0), y: Y(10) },
    data: {
      kind: "end",
      label: "Vrátit se na začátek workflow",
      status: "CALLBACK 3 MONTHS",
      tone: "blue",
    },
  },

  /* ---- NE větev (z dec-predan): support nedal kontakt ---- */
  {
    id: "support-said",
    type: "step",
    position: { x: X(2), y: Y(5) },
    data: { kind: "decision", label: "Co řekl support?" },
  },

  /* Varianta 2 — Support „pošlete email" */
  {
    id: "v2-send-email",
    type: "step",
    position: { x: X(1), y: Y(6) },
    data: {
      kind: "action",
      label: "Poslat email",
      detail: {
        why: "Email je často minimální brána do firmy.",
        contents: "Kratší pitch, přímo na info@.",
      },
    },
  },
  {
    id: "v2-followup",
    type: "step",
    position: { x: X(1), y: Y(7) },
    data: { kind: "action", label: "Follow-up" },
  },
  {
    id: "end-email-sent",
    type: "step",
    position: { x: X(1), y: Y(8) },
    data: {
      kind: "end",
      label: "Konec workflow",
      status: "EMAIL SENT",
      tone: "sky",
    },
  },

  /* Varianta 3 — Support „nemáme zájem" */
  {
    id: "v3-send-card",
    type: "step",
    position: { x: X(3), y: Y(6) },
    data: {
      kind: "action",
      label: "Přesto poslat vizitku",
      detail: { why: "Brand touch i přes odmítnutí." },
    },
  },
  {
    id: "v3-send-info",
    type: "step",
    position: { x: X(3), y: Y(7) },
    data: { kind: "action", label: "Přesto poslat krátké info" },
  },
  {
    id: "end-rejected",
    type: "step",
    position: { x: X(3), y: Y(8) },
    data: {
      kind: "end",
      label: "Konec workflow",
      status: "REJECTED",
      tone: "rose",
    },
  },

  /* ---- NE větev (z dec-pickup): nikdo nezvedá ---- */
  {
    id: "no-answer",
    type: "step",
    position: { x: X(5), y: Y(3) },
    data: { kind: "action", label: "Nikdo telefon nezvedá" },
  },
  {
    id: "create-callback",
    type: "step",
    position: { x: X(5), y: Y(4) },
    data: {
      kind: "action",
      label: "Vytvořit callback",
      detail: { why: "Druhý pokus má 40 % šanci se dovolat." },
    },
  },
  {
    id: "call-later",
    type: "step",
    position: { x: X(5), y: Y(5) },
    data: {
      kind: "action",
      label: "Zavolat později",
      when: "Stejný den, jiný blok.",
    },
  },
  {
    id: "end-no-answer",
    type: "step",
    position: { x: X(5), y: Y(6) },
    data: {
      kind: "end",
      label: "Vrátit se na začátek",
      status: "NO ANSWER",
      tone: "slate",
    },
  },
];

const EDGE = (
  id: string,
  source: string,
  target: string,
  label?: string,
  highlight?: "yes" | "no" | "a" | "b" | "c" | "d",
): Edge => ({
  id,
  source,
  target,
  label,
  type: "smoothstep",
  animated: false,
  data: { highlight },
});

const COLD_CALL_EDGES: Edge[] = [
  EDGE("e1", "start", "cold-call"),
  EDGE("e2", "cold-call", "dec-pickup"),
  // YES branch
  EDGE("e3", "dec-pickup", "support-recepce", "ANO", "yes"),
  EDGE("e4", "support-recepce", "dec-predan"),
  EDGE("e5", "dec-predan", "call-owner", "ANO", "yes"),
  EDGE("e6", "call-owner", "dec-owner-said"),
  EDGE("e7a", "dec-owner-said", "send-email", "A) Pošlete email", "a"),
  EDGE("e7b", "dec-owner-said", "book-meeting", "B) Mám zájem", "b"),
  EDGE("e7c", "dec-owner-said", "send-card", "C) Nemám zájem", "c"),
  EDGE("e7d", "dec-owner-said", "schedule-reminder", "D) Za 3 měsíce", "d"),
  // A path
  EDGE("a1", "send-email", "wait-1"),
  EDGE("a2", "wait-1", "dec-reply-1"),
  EDGE("a3", "dec-reply-1", "end-meeting", "ANO", "yes"),
  EDGE("a4", "dec-reply-1", "followup-1", "NE", "no"),
  EDGE("a5", "followup-1", "wait-2"),
  EDGE("a6", "wait-2", "dec-reply-2"),
  EDGE("a7", "dec-reply-2", "end-meeting", "ANO", "yes"),
  EDGE("a8", "dec-reply-2", "end-no-response", "NE", "no"),
  // B path
  EDGE("b1", "book-meeting", "meeting-booked"),
  EDGE("b2", "meeting-booked", "end-meeting"),
  // C path
  EDGE("c1", "send-card", "send-info"),
  EDGE("c2", "send-info", "end-not-interested"),
  // D path
  EDGE("d1", "schedule-reminder", "wait-3m"),
  EDGE("d2", "wait-3m", "recall"),
  EDGE("d3", "recall", "end-callback-3m"),
  EDGE("d4", "end-callback-3m", "cold-call", "loop"),
  // Support said path (NO of dec-predan)
  EDGE("s1", "dec-predan", "support-said", "NE", "no"),
  EDGE("s2", "support-said", "v2-send-email", "„Pošlete email”", "a"),
  EDGE("s3", "support-said", "v3-send-card", "„Nemáme zájem”", "c"),
  EDGE("v2a", "v2-send-email", "v2-followup"),
  EDGE("v2b", "v2-followup", "end-email-sent"),
  EDGE("v3a", "v3-send-card", "v3-send-info"),
  EDGE("v3b", "v3-send-info", "end-rejected"),
  // NO branch (no pickup)
  EDGE("n1", "dec-pickup", "no-answer", "NE", "no"),
  EDGE("n2", "no-answer", "create-callback"),
  EDGE("n3", "create-callback", "call-later"),
  EDGE("n4", "call-later", "end-no-answer"),
  EDGE("n5", "end-no-answer", "cold-call", "loop"),
];

export const COLD_CALL_WORKFLOW: OutreachWorkflow = {
  id: "cold-calling",
  name: "Cold Calling",
  description: "Telefonický outreach na rozhodovací osoby",
  icon: "phone",
  nodes: COLD_CALL_NODES,
  edges: COLD_CALL_EDGES,
};

/* --------------------------- EMAIL OUTREACH --------------------------- */

const EMAIL_NODES: Node<WorkflowNodeData>[] = [
  {
    id: "e-start",
    type: "step",
    position: { x: X(0), y: Y(0) },
    data: { kind: "start", label: "START" },
  },
  {
    id: "e-research",
    type: "step",
    position: { x: X(0), y: Y(1) },
    data: {
      kind: "action",
      label: "Research firmy + osoby",
      detail: {
        why: "Personalizace zdvojnásobuje reply rate.",
        contents: "LinkedIn, web, recent news.",
        kpi: "Min. 2 personal hooks per lead",
      },
    },
  },
  {
    id: "e-send",
    type: "step",
    position: { x: X(0), y: Y(2) },
    data: {
      kind: "action",
      label: "Poslat úvodní email",
      detail: {
        when: "Út–Čt 8:00–10:00 (nejvyšší open rate).",
        contents: "Subject 4–6 slov, body 60–90 slov, 1 CTA.",
        kpi: "Open rate 50 %+, reply 8 %+",
      },
    },
  },
  {
    id: "e-wait",
    type: "step",
    position: { x: X(0), y: Y(3) },
    data: { kind: "wait", label: "Čekat 3 dny" },
  },
  {
    id: "e-replied",
    type: "step",
    position: { x: X(0), y: Y(4) },
    data: { kind: "decision", label: "Odpověděl?" },
  },
  {
    id: "e-meeting",
    type: "step",
    position: { x: X(-2), y: Y(5) },
    data: {
      kind: "end",
      label: "Předat do obchodu",
      status: "MEETING BOOKED",
      tone: "emerald",
    },
  },
  {
    id: "e-followup-1",
    type: "step",
    position: { x: X(2), y: Y(5) },
    data: { kind: "action", label: "Follow-up #1 (bump)" },
  },
  {
    id: "e-wait-2",
    type: "step",
    position: { x: X(2), y: Y(6) },
    data: { kind: "wait", label: "Čekat 4 dny" },
  },
  {
    id: "e-followup-2",
    type: "step",
    position: { x: X(2), y: Y(7) },
    data: { kind: "action", label: "Follow-up #2 (value mail)" },
  },
  {
    id: "e-wait-3",
    type: "step",
    position: { x: X(2), y: Y(8) },
    data: { kind: "wait", label: "Čekat 6 dní" },
  },
  {
    id: "e-followup-3",
    type: "step",
    position: { x: X(2), y: Y(9) },
    data: { kind: "action", label: "Follow-up #3 (break-up)" },
  },
  {
    id: "e-end-no-resp",
    type: "step",
    position: { x: X(2), y: Y(10) },
    data: {
      kind: "end",
      label: "Konec sekvence",
      status: "NO RESPONSE",
      tone: "slate",
    },
  },
];

const EMAIL_EDGES: Edge[] = [
  EDGE("ee1", "e-start", "e-research"),
  EDGE("ee2", "e-research", "e-send"),
  EDGE("ee3", "e-send", "e-wait"),
  EDGE("ee4", "e-wait", "e-replied"),
  EDGE("ee5", "e-replied", "e-meeting", "ANO", "yes"),
  EDGE("ee6", "e-replied", "e-followup-1", "NE", "no"),
  EDGE("ee7", "e-followup-1", "e-wait-2"),
  EDGE("ee8", "e-wait-2", "e-followup-2"),
  EDGE("ee9", "e-followup-2", "e-wait-3"),
  EDGE("ee10", "e-wait-3", "e-followup-3"),
  EDGE("ee11", "e-followup-3", "e-end-no-resp"),
];

export const EMAIL_WORKFLOW: OutreachWorkflow = {
  id: "email-outreach",
  name: "Email Outreach",
  description: "Sekvenční emailová kampaň s personalizací",
  icon: "mail",
  nodes: EMAIL_NODES,
  edges: EMAIL_EDGES,
};

export const ALL_WORKFLOWS: OutreachWorkflow[] = [
  COLD_CALL_WORKFLOW,
  EMAIL_WORKFLOW,
];
