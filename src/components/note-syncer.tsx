"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isLegacySyncRoute } from "@/components/legacy/legacy-sync-routes";
import { Check, Loader2, X } from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";

interface SourceRecord {
  key: string;
  email?: string;
  note?: string;
}

interface AuditReport {
  sourceTotal: number;
  sourceWithNote: number;
  matched: number;
  updated: number;
  unmatched: number;
  unmatchedKeys: string[];
}

const stripDia = (s: any) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

const normalizeDomain = (s: any) =>
  stripDia(s)
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "")
    .split(/[\/?#]/)[0];

const TLD_STRIP = /\.(cz|com|eu|sk|net|org|io|app|shop|cn|de|at|pl|hu)$/;

/**
 * One-shot synchronisation of notes from the bundled
 * /public/seed/notes-sync.json file into the lead database.
 *
 *  - Matches by normalised domain (website) FIRST
 *  - Falls back to company-name match if no domain hit
 *  - Only updates leads whose source note is non-empty
 *  - Never adds new leads — only patches existing ones
 *  - Runs once; flag persists so refresh is safe
 */
export function NoteSyncer() {
  const hydrated = useHydrated();
  const synced = useAppStore((s) => s.syncedNotes);
  const leads = useAppStore((s) => s.leads);
  const applyNoteMap = useAppStore((s) => s.applyNoteMap);
  const mark = useAppStore((s) => s.markSyncedNotes);
  const pathname = usePathname();
  const allowToast = isLegacySyncRoute(pathname);
  const [status, setStatus] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [report, setReport] = useState<AuditReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const triggered = useRef(false);

  useEffect(() => {
    if (!hydrated || synced || triggered.current || leads.length === 0) return;
    triggered.current = true;
    let cancelled = false;
    (async () => {
      try {
        setStatus("loading");
        const res = await fetch("/seed/notes-sync.json");
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        const src: SourceRecord[] = await res.json();
        if (cancelled) return;

        // Build lead lookup maps
        const byDomain = new Map<string, string>(); // domain → leadId
        const byCompany = new Map<string, string>(); // company → leadId
        const byCompanyStem = new Map<string, string>(); // first word of company
        for (const l of leads) {
          const d = normalizeDomain(l.website);
          if (d && !byDomain.has(d)) byDomain.set(d, l.id);
          const c = stripDia(l.company);
          if (c) {
            if (!byCompany.has(c)) byCompany.set(c, l.id);
            const stem = c.split(/\s+/)[0];
            if (stem && !byCompanyStem.has(stem)) byCompanyStem.set(stem, l.id);
          }
        }

        const noteMap: Record<string, string> = {};
        const unmatched: string[] = [];
        let matched = 0;
        let sourceWithNote = 0;
        let updated = 0;

        for (const rec of src) {
          if (!rec.key) continue;
          const note = (rec.note ?? "").trim();
          if (!note) continue;
          sourceWithNote++;

          const dom = normalizeDomain(rec.key);
          const stem = dom.replace(TLD_STRIP, "");
          const company = stripDia(rec.key);

          let leadId =
            byDomain.get(dom) ??
            byCompany.get(company) ??
            byCompany.get(stem) ??
            byCompanyStem.get(stem);

          if (!leadId) {
            unmatched.push(rec.key);
            continue;
          }
          matched++;
          // Only count as "updated" if the note actually changes
          const cur = leads.find((l) => l.id === leadId);
          if (cur && cur.notes !== note) {
            noteMap[leadId] = note;
            updated++;
          }
        }

        if (Object.keys(noteMap).length > 0) applyNoteMap(noteMap);
        mark(true);

        const auditReport: AuditReport = {
          sourceTotal: src.length,
          sourceWithNote,
          matched,
          updated,
          unmatched: unmatched.length,
          unmatchedKeys: unmatched.slice(0, 20),
        };
        if (!cancelled) {
          setReport(auditReport);
          setStatus("done");
          console.log("[NoteSyncer] audit", auditReport);
          // hide after a bit
          setTimeout(() => setStatus("idle"), 8000);
        }
      } catch (e) {
        console.error("[NoteSyncer] failed:", e);
        if (!cancelled) {
          setError(String(e));
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, synced, leads, applyNoteMap, mark]);

  if (status === "idle" || !allowToast) return null;

  return (
    <div className="fixed bottom-20 right-4 z-[100] max-w-sm rounded-lg border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl animate-fade-in">
      {status === "loading" && (
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Synchronizuji poznámky ze zdrojového souboru…</span>
        </div>
      )}
      {status === "done" && report && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-success">
            <Check className="h-4 w-4" /> Synchronizace dokončena
          </div>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            <li>
              Zdroj: <strong>{report.sourceTotal}</strong> záznamů,{" "}
              <strong>{report.sourceWithNote}</strong> s poznámkou
            </li>
            <li>
              Spárováno: <strong className="text-foreground">{report.matched}</strong> ·
              aktualizováno:{" "}
              <strong className="text-foreground">{report.updated}</strong>
            </li>
            <li>
              Nespárováno: <strong>{report.unmatched}</strong>
              {report.unmatched > 0 && (
                <span> (vypsáno v console.log)</span>
              )}
            </li>
          </ul>
        </div>
      )}
      {status === "error" && (
        <div className="flex items-start gap-2 text-destructive">
          <X className="h-4 w-4 shrink-0" />
          <span>Synchronizace selhala: {error}</span>
        </div>
      )}
    </div>
  );
}
