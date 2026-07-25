"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { idbStorage } from "@/lib/idb-storage";
import {
  ChatMessage,
  DayMetric,
  Habit,
  Lead,
  Note,
  Sheet,
  Task,
} from "@/types";
import {
  buildSeedHabits,
  buildSeedMetrics,
  buildSeedNotes,
  buildSeedTasks,
} from "@/data/seed";
import { todayISO, uid } from "@/lib/utils";

const JARVIS_HANDOFF_BODY = `Předáno z týmu — k integraci do **mamhlad** projektu.

## Co je hotové

**\`start.sh\`** — aktualizováno, spouští dvě instance backendu:

- **:8340** (SSL) — pro browser na \`https://localhost:5173\`
- **:8341** (plain HTTP) — pro mobilní app na \`ws://192.168.0.100:8341/ws/voice\`

**\`JarvisScreen.tsx\`** je uložen na \`/Users/matej/Desktop/jarvis/JarvisScreen.tsx\`. Zkopíruj do **mamhlad** projektu a zapoj do navigátoru.

## 3 kroky pro integraci do mamhlad

### 1. Nainstaluj závislosti (v mamhlad složce)

\`\`\`bash
npx expo install expo-speech-recognition expo-av expo-file-system
\`\`\`

### 2. Přidej plugin do \`app.json\`

\`\`\`json
"plugins": [
  ["expo-speech-recognition", {
    "microphonePermission": "Allow JARVIS to use your microphone"
  }]
]
\`\`\`

### 3. Přidej do navigátoru

\`\`\`tsx
import JarvisScreen from './JarvisScreen';
// uvnitř Stack/Tab navigátoru:
<Stack.Screen name="Jarvis" component={JarvisScreen} />
\`\`\`

## Jak ten screen funguje

- Tmavá obrazovka s pulzující koulí — **tap** koule = připojit, **tap znova** = odpojit
- 🔵 **Modrá** = poslouchá · 🟡 **Žlutá** = přemýšlí · 🟢 **Zelená** = mluví
- Czech STT přes \`expo-speech-recognition\` (\`cs-CZ\`) — auto-restart po každé větě
- Přehrává JARVIS MP3 odpovědi přes \`expo-av\` — fronta pro víc vět za sebou
- **Mic button** vpravo nahoře — mute/unmute bez odpojení
- Auto-reconnect když spadne WebSocket
`;

interface AppState {
  hydrated: boolean;
  leads: Lead[];
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  metrics: DayMetric[];
  chat: ChatMessage[];
  /** True once the bundled OUTREACH LEADY dataset has been auto-imported. */
  seededOutreach: boolean;
  /** True once notes from the master Numbers file have been merged into leads. */
  syncedNotes: boolean;
  /** True once pipelines were assigned from source-file colors. */
  syncedPipelines: boolean;
  /** True once batch-2 notes + first-email-dates have been merged. */
  syncedNotesBatch2: boolean;

  // Cold Calling sheets (tabs)
  sheets: Sheet[];
  activeSheetId: string;

  setHydrated: (v: boolean) => void;
  markSeededOutreach: (v: boolean) => void;
  markSyncedNotes: (v: boolean) => void;
  markSyncedPipelines: (v: boolean) => void;
  markSyncedNotesBatch2: (v: boolean) => void;
  /** Apply a many-leads-at-once note update from a {leadId: note} map. */
  applyNoteMap: (map: Record<string, string>) => void;
  /** Apply a {leadId: pipeline} map setting the lead.pipeline field. */
  applyPipelineMap: (map: Record<string, string>) => void;
  /** Apply batch-2: {leadId: { notes, firstEmailDate, email? }}. Overwrites. */
  applyNotesBatch2: (
    map: Record<
      string,
      { notes?: string | null; firstEmailDate?: string | null; email?: string | null }
    >,
  ) => void;

  // Sheets
  createSheet: (name?: string) => string;
  renameSheet: (id: string, name: string) => void;
  deleteSheet: (id: string) => void;
  duplicateSheet: (id: string) => string;
  reorderSheets: (orderedIds: string[]) => void;
  setActiveSheet: (id: string) => void;
  addLeadsToSheet: (sheetId: string, leadIds: string[]) => void;
  removeLeadsFromSheet: (sheetId: string, leadIds: string[]) => void;
  moveLeadsToSheet: (
    fromSheetId: string,
    toSheetId: string,
    leadIds: string[],
  ) => void;

  // Leads
  addLead: (lead?: Partial<Lead>) => string;
  updateLead: (id: string, patch: Partial<Lead>) => void;
  deleteLeads: (ids: string[]) => void;
  bulkUpdateLeads: (ids: string[], patch: Partial<Lead>) => void;
  importLeads: (rows: Partial<Lead>[]) => string[];
  addLeadActivity: (id: string, text: string, type?: string) => void;

  // Tasks
  addTask: (task: Partial<Task>) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;

  // Habits
  toggleHabit: (id: string, date: string) => void;
  addHabit: (h: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;

  // Notes
  addNote: (n?: Partial<Note>) => string;
  updateNote: (id: string, patch: Partial<Note>) => void;
  deleteNote: (id: string) => void;

  // Chat
  addChatMessage: (m: ChatMessage) => void;
  clearChat: () => void;

  resetAll: () => void;
  clearAll: () => void;
  replaceAll: (data: Partial<Pick<AppState, "leads" | "tasks" | "habits" | "notes" | "metrics" | "chat">>) => void;
}

function emptyLead(partial?: Partial<Lead>): Lead {
  return {
    id: uid("lead"),
    company: "",
    website: "",
    phone: "",
    email: "",
    status: "New",
    priority: "Medium",
    notes: "",
    lastContact: null,
    nextFollowUp: null,
    owner: "Matěj Moucha",
    tags: [],
    activity: [],
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      leads: [],
      tasks: [],
      habits: [],
      notes: [],
      metrics: [],
      chat: [],
      seededOutreach: false,
      syncedNotes: false,
      syncedPipelines: false,
      syncedNotesBatch2: false,
      sheets: [
        {
          id: "all",
          name: "Všechny leady",
          system: true,
          createdAt: new Date().toISOString(),
        },
      ],
      activeSheetId: "all",

      setHydrated: (v) => set({ hydrated: v }),
      markSeededOutreach: (v) => set({ seededOutreach: v }),
      markSyncedNotes: (v) => set({ syncedNotes: v }),
      markSyncedPipelines: (v) => set({ syncedPipelines: v }),
      markSyncedNotesBatch2: (v) => set({ syncedNotesBatch2: v }),
      applyNoteMap: (map) =>
        set((s) => ({
          leads: s.leads.map((l) =>
            map[l.id] !== undefined ? { ...l, notes: map[l.id] } : l,
          ),
        })),
      applyPipelineMap: (map) =>
        set((s) => ({
          leads: s.leads.map((l) =>
            map[l.id] !== undefined ? { ...l, pipeline: map[l.id] } : l,
          ),
        })),
      applyNotesBatch2: (map) =>
        set((s) => ({
          leads: s.leads.map((l) => {
            const patch = map[l.id];
            if (!patch) return l;
            const next: any = { ...l };
            if (patch.notes !== undefined && patch.notes !== null)
              next.notes = patch.notes;
            if (patch.firstEmailDate !== undefined)
              next.firstEmailDate = patch.firstEmailDate;
            if (patch.email !== undefined && patch.email !== null && !l.email)
              next.email = patch.email;
            return next;
          }),
        })),

      createSheet: (name) => {
        const id = uid("sheet");
        set((s) => {
          const n =
            name?.trim() ||
            `Nový list ${s.sheets.filter((sh) => !sh.system).length + 1}`;
          return {
            sheets: [
              ...s.sheets,
              {
                id,
                name: n,
                leadIds: [],
                createdAt: new Date().toISOString(),
              },
            ],
            activeSheetId: id,
          };
        });
        return id;
      },
      renameSheet: (id, name) =>
        set((s) => ({
          sheets: s.sheets.map((sh) =>
            sh.id === id ? { ...sh, name: name.trim() || sh.name } : sh,
          ),
        })),
      deleteSheet: (id) =>
        set((s) => {
          const sh = s.sheets.find((x) => x.id === id);
          // Only the master virtual sheet is truly undeletable; everything
          // else (incl. auto-created pipeline views) can be removed.
          if (!sh || id === "all") return {};
          const sheets = s.sheets.filter((x) => x.id !== id);
          const active =
            s.activeSheetId === id ? sheets[0]?.id ?? "all" : s.activeSheetId;
          return { sheets, activeSheetId: active };
        }),
      duplicateSheet: (id) => {
        const newId = uid("sheet");
        set((s) => {
          const src = s.sheets.find((x) => x.id === id);
          if (!src) return {};
          return {
            sheets: [
              ...s.sheets,
              {
                id: newId,
                name: `${src.name} (kopie)`,
                leadIds: src.leadIds ? [...src.leadIds] : undefined,
                color: src.color,
                createdAt: new Date().toISOString(),
              },
            ],
            activeSheetId: newId,
          };
        });
        return newId;
      },
      reorderSheets: (orderedIds) =>
        set((s) => {
          const byId = new Map(s.sheets.map((sh) => [sh.id, sh]));
          const reordered: Sheet[] = [];
          for (const id of orderedIds) {
            const sh = byId.get(id);
            if (sh) reordered.push(sh);
          }
          // append anything not in the ordered list (defensive)
          for (const sh of s.sheets) if (!orderedIds.includes(sh.id)) reordered.push(sh);
          return { sheets: reordered };
        }),
      setActiveSheet: (id) => set({ activeSheetId: id }),
      addLeadsToSheet: (sheetId, leadIds) =>
        set((s) => ({
          sheets: s.sheets.map((sh) => {
            if (sh.id !== sheetId || !sh.leadIds) return sh;
            const merged = Array.from(new Set([...sh.leadIds, ...leadIds]));
            return { ...sh, leadIds: merged };
          }),
        })),
      removeLeadsFromSheet: (sheetId, leadIds) =>
        set((s) => ({
          sheets: s.sheets.map((sh) =>
            sh.id === sheetId && sh.leadIds
              ? { ...sh, leadIds: sh.leadIds.filter((id) => !leadIds.includes(id)) }
              : sh,
          ),
        })),
      moveLeadsToSheet: (fromSheetId, toSheetId, leadIds) =>
        set((s) => {
          const idSet = new Set(leadIds);

          // Special target: virtual "Všechny leady" → strip ALL membership.
          //   - clears lead.pipeline
          //   - removes the lead from every manual leadIds sheet
          // Result: lead surfaces only in the master view.
          if (toSheetId === "all") {
            return {
              leads: s.leads.map((l) =>
                idSet.has(l.id) ? { ...l, pipeline: null } : l,
              ),
              sheets: s.sheets.map((sh) =>
                sh.leadIds
                  ? {
                      ...sh,
                      leadIds: sh.leadIds.filter((id) => !idSet.has(id)),
                    }
                  : sh,
              ),
            };
          }

          const fromSheet = s.sheets.find((sh) => sh.id === fromSheetId);
          const toSheet = s.sheets.find((sh) => sh.id === toSheetId);

          // Pipeline adjustments so the lead actually shows in TO and
          // disappears from FROM when either side is pipeline-filtered.
          let leads = s.leads;
          if (fromSheet?.pipelineFilter || toSheet?.pipelineFilter) {
            leads = s.leads.map((l) => {
              if (!idSet.has(l.id)) return l;
              if (toSheet?.pipelineFilter)
                return { ...l, pipeline: toSheet.pipelineFilter };
              if (fromSheet?.pipelineFilter && !toSheet?.pipelineFilter)
                return { ...l, pipeline: null };
              return l;
            });
          }

          // leadIds membership for manual sheets.
          const sheets = s.sheets.map((sh) => {
            if (sh.id === fromSheetId && sh.leadIds) {
              return {
                ...sh,
                leadIds: sh.leadIds.filter((id) => !idSet.has(id)),
              };
            }
            if (sh.id === toSheetId && sh.leadIds) {
              return {
                ...sh,
                leadIds: Array.from(new Set([...sh.leadIds, ...leadIds])),
              };
            }
            return sh;
          });

          return { leads, sheets };
        }),

      addLead: (lead) => {
        const l = emptyLead(lead);
        set((s) => {
          const sheets = s.sheets.map((sh) =>
            sh.id === s.activeSheetId && sh.leadIds
              ? { ...sh, leadIds: [l.id, ...sh.leadIds] }
              : sh,
          );
          return { leads: [l, ...s.leads], sheets };
        });
        return l.id;
      },
      updateLead: (id, patch) =>
        set((s) => ({
          leads: s.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        })),
      deleteLeads: (ids) =>
        set((s) => ({
          leads: s.leads.filter((l) => !ids.includes(l.id)),
          // remove deleted IDs from every sheet
          sheets: s.sheets.map((sh) =>
            sh.leadIds
              ? { ...sh, leadIds: sh.leadIds.filter((x) => !ids.includes(x)) }
              : sh,
          ),
        })),
      bulkUpdateLeads: (ids, patch) =>
        set((s) => ({
          leads: s.leads.map((l) =>
            ids.includes(l.id) ? { ...l, ...patch } : l,
          ),
        })),
      importLeads: (rows) => {
        const mapped = rows
          .filter((r) =>
            Object.values(r).some((v) => v !== undefined && v !== null && v !== ""),
          )
          .map((r) => emptyLead(r));
        set((s) => {
          const newIds = mapped.map((l) => l.id);
          const sheets = s.sheets.map((sh) =>
            sh.id === s.activeSheetId && sh.leadIds
              ? { ...sh, leadIds: [...newIds, ...sh.leadIds] }
              : sh,
          );
          return { leads: [...mapped, ...s.leads], sheets };
        });
        return mapped.map((l) => l.id);
      },
      addLeadActivity: (id, text, type = "note") =>
        set((s) => ({
          leads: s.leads.map((l) =>
            l.id === id
              ? {
                  ...l,
                  lastContact:
                    type === "call" || type === "meeting"
                      ? todayISO()
                      : l.lastContact,
                  activity: [
                    {
                      id: uid("act"),
                      type: type as never,
                      text,
                      at: new Date().toISOString(),
                    },
                    ...l.activity,
                  ],
                }
              : l,
          ),
        })),

      addTask: (task) =>
        set((s) => ({
          tasks: [
            {
              id: uid("task"),
              title: task.title || "Untitled task",
              notes: task.notes,
              status: task.status || "Todo",
              priority: task.priority || "Medium",
              due: task.due ?? todayISO(),
              estimateMins: task.estimateMins ?? 30,
              createdAt: new Date().toISOString(),
              completedAt: null,
            },
            ...s.tasks,
          ],
        })),
      updateTask: (id, patch) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status: t.status === "Done" ? "Todo" : "Done",
                  completedAt:
                    t.status === "Done" ? null : new Date().toISOString(),
                }
              : t,
          ),
        })),
      deleteTask: (id) =>
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),

      toggleHabit: (id, date) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const log = { ...h.log };
            if (log[date]) delete log[date];
            else log[date] = true;
            return { ...h, log };
          }),
        })),
      addHabit: (h) =>
        set((s) => ({
          habits: [
            ...s.habits,
            {
              id: uid("habit"),
              name: h.name || "New habit",
              emoji: h.emoji || "✅",
              color: h.color || "245 80% 66%",
              cadenceTarget: h.cadenceTarget ?? 5,
              log: {},
              createdAt: new Date().toISOString(),
            },
          ],
        })),
      deleteHabit: (id) =>
        set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),

      addNote: (n) => {
        const id = uid("note");
        const now = new Date().toISOString();
        set((s) => ({
          notes: [
            {
              id,
              title: n?.title || "Untitled note",
              body: n?.body || "",
              folder: n?.folder || "Inbox",
              tags: n?.tags || [],
              pinned: false,
              createdAt: now,
              updatedAt: now,
            },
            ...s.notes,
          ],
        }));
        return id;
      },
      updateNote: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id
              ? { ...n, ...patch, updatedAt: new Date().toISOString() }
              : n,
          ),
        })),
      deleteNote: (id) =>
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

      addChatMessage: (m) => set((s) => ({ chat: [...s.chat, m] })),
      clearChat: () => set({ chat: [] }),

      resetAll: () =>
        set({
          leads: [],
          tasks: buildSeedTasks(),
          habits: buildSeedHabits(),
          notes: buildSeedNotes(),
          metrics: buildSeedMetrics(),
          chat: [],
        }),
      clearAll: () =>
        set({ leads: [], tasks: [], habits: [], notes: [], chat: [] }),
      replaceAll: (data) =>
        set((s) => ({
          leads: data.leads ?? s.leads,
          tasks: data.tasks ?? s.tasks,
          habits: data.habits ?? s.habits,
          notes: data.notes ?? s.notes,
          metrics: data.metrics ?? s.metrics,
          chat: data.chat ?? s.chat,
        })),
    }),
    {
      name: "apex-os-store",
      version: 14,
      migrate: (persisted: any, version) => {
        if (!persisted) return persisted;
        let next = persisted;
        // v3: wipe leads — user re-imports fresh datasets.
        if (version < 3) next = { ...next, leads: [] };
        // v4: prepend the JARVIS / mamhlad handoff note.
        if (version < 4) {
          const note = {
            id: uid("note"),
            title: "JARVIS — Mobile setup (mamhlad)",
            folder: "Handoffy",
            tags: ["jarvis", "mamhlad", "handoff"],
            pinned: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            body: JARVIS_HANDOFF_BODY,
          };
          next = { ...next, notes: [note, ...(next.notes ?? [])] };
        }
        // v5: wipe all demo/fake data per user request — keep only real
        // imported leads and any user-added notes (drop seed-note titles).
        if (version < 5) {
          const SEED_NOTE_TITLES = new Set([
            "Cold call opener that converts",
            "Q2 pipeline targets",
            "Decathlon — account notes",
            "Daily operating rhythm",
          ]);
          next = {
            ...next,
            tasks: [],
            habits: [],
            metrics: [],
            chat: [],
            notes: (next.notes ?? []).filter(
              (n: any) => !SEED_NOTE_TITLES.has(n?.title),
            ),
          };
        }
        // v6: introduce Sheets. Seed the virtual "Všechny leady" sheet for
        // existing users so their leads show up in the new tabbed UI.
        if (version < 6) {
          const hasAll = (next.sheets ?? []).some(
            (sh: any) => sh?.id === "all",
          );
          const seeded = hasAll
            ? next.sheets
            : [
                {
                  id: "all",
                  name: "Všechny leady",
                  system: true,
                  createdAt: new Date().toISOString(),
                },
                ...((next.sheets ?? []) as any[]),
              ];
          next = {
            ...next,
            sheets: seeded,
            activeSheetId: next.activeSheetId ?? "all",
          };
        }
        // v7: one-off cleanup per user request — deduplicate leads
        // (same email + company + website, case + diacritic insensitive)
        // and move specific leads (blueroad / fuski / Česká nádrž /
        // Elektromateriál) into the existing "closed" sheet.
        if (version < 7) {
          const stripDia = (s: any) =>
            String(s ?? "")
              .normalize("NFD")
              .replace(/[̀-ͯ]/g, "")
              .trim()
              .toLowerCase();
          const normalizeUrl = (s: any) =>
            stripDia(s)
              .replace(/^https?:\/\//, "")
              .replace(/^www\./, "")
              .replace(/\/+$/, "");

          const leads: any[] = next.leads ?? [];
          const sheets: any[] = next.sheets ?? [];

          // === dedup ===
          const seen = new Map<string, string>();
          const dupIds = new Set<string>();
          for (const lead of leads) {
            const email = stripDia(lead.email);
            const company = stripDia(lead.company);
            const website = normalizeUrl(lead.website);
            // skip "all-empty" rows from dedup
            if (!email && !company && !website) continue;
            const key = `${email}||${company}||${website}`;
            if (seen.has(key)) dupIds.add(lead.id);
            else seen.set(key, lead.id);
          }

          // === detect leads to move into "closed" ===
          const PATTERNS = [
            "blueroad",
            "fuski",
            "ceska nadrz",
            "elektromaterial",
          ];
          const moveIds: string[] = [];
          for (const lead of leads) {
            if (dupIds.has(lead.id)) continue;
            const haystack = stripDia(
              `${lead.company ?? ""} ${lead.website ?? ""} ${lead.email ?? ""}`,
            );
            if (PATTERNS.some((p) => haystack.includes(p)))
              moveIds.push(lead.id);
          }

          const cleanedLeads = leads.filter((l) => !dupIds.has(l.id));
          const cleanedSheets = sheets.map((sh: any) => {
            let leadIds: string[] | undefined = sh.leadIds;
            if (leadIds) {
              leadIds = leadIds.filter((id: string) => !dupIds.has(id));
            }
            if (
              leadIds !== undefined &&
              (sh.name ?? "").toString().trim().toLowerCase() === "closed"
            ) {
              leadIds = Array.from(new Set([...leadIds, ...moveIds]));
            }
            return { ...sh, leadIds };
          });

          next = { ...next, leads: cleanedLeads, sheets: cleanedSheets };
        }
        // v8: undo v7's auto-move per user request — pull blueroad / fuski /
        // Česká nádrž / Elektromateriál back out of the "closed" sheet so they
        // reappear in the virtual "Všechny leady" view.
        if (version < 8) {
          const stripDia2 = (s: any) =>
            String(s ?? "")
              .normalize("NFD")
              .replace(/[̀-ͯ]/g, "")
              .trim()
              .toLowerCase();
          const PATTERNS_BACK = [
            "blueroad",
            "fuski",
            "ceska nadrz",
            "elektromaterial",
          ];
          const leads2: any[] = next.leads ?? [];
          const matchIds = new Set<string>();
          for (const lead of leads2) {
            const haystack = stripDia2(
              `${lead.company ?? ""} ${lead.website ?? ""} ${lead.email ?? ""}`,
            );
            if (PATTERNS_BACK.some((p) => haystack.includes(p)))
              matchIds.add(lead.id);
          }
          next = {
            ...next,
            sheets: (next.sheets ?? []).map((sh: any) => {
              if (
                sh.leadIds !== undefined &&
                (sh.name ?? "").toString().trim().toLowerCase() === "closed"
              ) {
                return {
                  ...sh,
                  leadIds: sh.leadIds.filter((id: string) => !matchIds.has(id)),
                };
              }
              return sh;
            }),
          };
        }
        // v9: introduce pipeline-filter sheets. Seed POSLAT EMAIL and
        // NEZVEDÁ as system pipeline-views. They show every lead with
        // matching `pipeline` field — non-owning, so leads stay in
        // "Všechny leady" too.
        if (version < 9) {
          const existing: any[] = next.sheets ?? [];
          const haveByFilter = (filter: string) =>
            existing.some((sh: any) => sh.pipelineFilter === filter);
          const newSheets = [...existing];
          if (!haveByFilter("POSLAT EMAIL")) {
            newSheets.push({
              id: "pipeline-poslat-email",
              name: "POSLAT EMAIL",
              pipelineFilter: "POSLAT EMAIL",
              system: true,
              createdAt: new Date().toISOString(),
            });
          }
          if (!haveByFilter("NEZVEDÁ")) {
            newSheets.push({
              id: "pipeline-nezveda",
              name: "NEZVEDÁ",
              pipelineFilter: "NEZVEDÁ",
              system: true,
              createdAt: new Date().toISOString(),
            });
          }
          next = { ...next, sheets: newSheets };
        }
        // v10: rename the "Odmítnuto" Status Tag to "Nemá zájem" so the
        // dropdown label matches the user's mental model.
        if (version < 10) {
          next = {
            ...next,
            leads: (next.leads ?? []).map((l: any) =>
              l?.statusTagOverride === "Odmítnuto"
                ? { ...l, statusTagOverride: "Nemá zájem" }
                : l,
            ),
          };
        }
        // v11: classify every lead that has a note into a pipeline view.
        //   - Only sets lead.pipeline if it's NOT already set (preserves
        //     prior assignments from color-sync and manual edits).
        //   - Uses non-owning pipeline-filter sheets so the lead stays
        //     visible in "Všechny leady" AND appears in the bucket sheet.
        //   - Anything that doesn't match a clear rule goes into NEVÍM.
        if (version < 11) {
          const stripDiaCls = (s: any) =>
            String(s ?? "")
              .normalize("NFD")
              .replace(/[̀-ͯ]/g, "")
              .trim()
              .toLowerCase();

          const classify = (notes: string): string | null => {
            const n = stripDiaCls(notes);
            if (!n) return null;
            // Priority: most-actionable next-step wins.
            // 1) POSLAT EMAIL — "rdy/rdi/posláno/poslat email"
            if (
              /\brdy\b|\brdi\b|posl[au]no\s*rdy|odesl[au]no\s*rdy|poslat\s*email|odeslat\s*email|email\s*posl|email\s*odesl|email\s*sent/.test(
                n,
              )
            )
              return "POSLAT EMAIL";
            // 2) SCHŮZKA
            if (/sch[uo]zk|meeting|domluven[au]\s*sch/.test(n))
              return "SCHŮZKA";
            // 3) NEMÁ ZÁJEM (negative-final). Check BEFORE ZÁJEM.
            if (
              /nem[au]\s*z[au]jem|nen[ui]\s*z[au]jem|\bnezajem\b|odmitn|not\s*interested|\brejected\b/.test(
                n,
              )
            )
              return "NEMÁ ZÁJEM";
            // 4) ZÁJEM
            if (/\bm[au]\s*z[au]jem\b|\bzajem\b|interested|prej\s*ma\s*zajem/.test(n))
              return "ZÁJEM";
            // 5) CALLBACK (scheduled callback)
            if (/callback|\bcb\b|zavolat\s*zpet|zavolat\s*znova|call\s*back/.test(n))
              return "CALLBACK";
            // 6) NEZVEDÁ
            if (/nezved|neber[ou]|no\s*answer/.test(n))
              return "NEZVEDÁ";
            // 7) ZAVOLAT POZDĚJI
            if (/zavolat\s*pozdej|pozdej[is]\s*zavolat|\blater\b|zavolat\s*v\b/.test(n))
              return "ZAVOLAT POZDĚJI";
            // 8) ROZJEDNANÉ
            if (/rozjedn|jedn[au]me|jedn[au]te|in\s*progress/.test(n))
              return "ROZJEDNANÉ";
            // 9) JEŠTĚ SE OZVAT
            if (/jest[eě]\s*se\s*ozvat|ozvat\s*se|domluvit/.test(n))
              return "JEŠTĚ SE OZVAT";
            // 10) Fallback bucket — notes exist but classifier doesn't know.
            return "NEVÍM";
          };

          const leadsCls = (next.leads ?? []).map((l: any) => {
            // Preserve any pipeline already set (color-sync, manual, …).
            if (l?.pipeline) return l;
            const notes = String(l?.notes ?? "").trim();
            if (!notes) return l;
            const p = classify(notes);
            if (!p) return l;
            return { ...l, pipeline: p };
          });

          // Make sure every bucket has a pipeline-filter sheet.
          const NEW_BUCKETS = [
            "POSLAT EMAIL",
            "SCHŮZKA",
            "NEMÁ ZÁJEM",
            "ZÁJEM",
            "CALLBACK",
            "NEZVEDÁ",
            "ZAVOLAT POZDĚJI",
            "ROZJEDNANÉ",
            "JEŠTĚ SE OZVAT",
            "NEVÍM",
          ];
          const existingSheets: any[] = next.sheets ?? [];
          const sheetsCls = [...existingSheets];
          for (const bucket of NEW_BUCKETS) {
            const exists = existingSheets.some(
              (sh: any) => sh.pipelineFilter === bucket,
            );
            if (!exists) {
              sheetsCls.push({
                id:
                  "pipeline-" +
                  stripDiaCls(bucket).replace(/\s+/g, "-"),
                name: bucket,
                pipelineFilter: bucket,
                system: true,
                createdAt: new Date().toISOString(),
              });
            }
          }

          next = { ...next, leads: leadsCls, sheets: sheetsCls };
        }
        // v12: per user request — wipe pipeline + statusTagOverride from
        // every lead so the Pipeline column and manually-set Status Tag
        // are clean across the whole "Všechny leady" view.
        // Notes are intentionally kept (real data, source of auto-tags).
        if (version < 12) {
          next = {
            ...next,
            leads: (next.leads ?? []).map((l: any) => ({
              ...l,
              pipeline: null,
              statusTagOverride: null,
            })),
          };
        }
        // v13: introduce firstEmailDate field + reset syncedNotesBatch2 so
        // the new note batch is applied on next hydration.
        if (version < 13) {
          next = {
            ...next,
            syncedNotesBatch2: false,
            leads: (next.leads ?? []).map((l: any) => ({
              ...l,
              firstEmailDate: l.firstEmailDate ?? null,
            })),
          };
        }
        // v14: re-run batch-2 sync to pick up the split
        // "i-zahradninabytek.cz / i-podlahy.cz" entries (now 605 records,
        // 100% match) and any other JSON edits.
        if (version < 14) {
          next = { ...next, syncedNotesBatch2: false };
        }
        return next;
      },
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({
        leads: s.leads,
        tasks: s.tasks,
        habits: s.habits,
        notes: s.notes,
        metrics: s.metrics,
        chat: s.chat,
        seededOutreach: s.seededOutreach,
        syncedNotes: s.syncedNotes,
        syncedPipelines: s.syncedPipelines,
        syncedNotesBatch2: s.syncedNotesBatch2,
        sheets: s.sheets,
        activeSheetId: s.activeSheetId,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
