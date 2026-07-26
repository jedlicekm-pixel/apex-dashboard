"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isLegacySyncRoute } from "@/components/legacy/legacy-sync-routes";
import { Check, Loader2, X } from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";

interface BatchRecord {
  key: string;
  raw_key?: string;
  email?: string | null;
  note?: string | null;
  firstEmailDate?: string | null;
}

interface AuditReport {
  sourceTotal: number;
  sourceWithNote: number;
  sourceWithDate: number;
  matched: number;
  updatedNotes: number;
  updatedDates: number;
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
 * Batch-2 note + first-email-date sync.
 *
 *  - Source: /seed/notes-batch-2.json (parsed from user's dump).
 *  - Matches every record to an existing lead by normalised website domain
 *    first, then by company-name stem (TLD stripped).
 *  - For matched leads, overwrites `notes` with the source-of-truth note
 *    AND sets `firstEmailDate` from the date column.
 *  - Never adds new leads. Never deletes leads. Pipeline architecture
 *    untouched.
 *  - Runs exactly once per browser (flag `syncedNotesBatch2` in IDB).
 */
export function NoteSyncerV2() {
  const hydrated = useHydrated();
  const synced = useAppStore((s) => s.syncedNotesBatch2);
  const leads = useAppStore((s) => s.leads);
  const applyNotesBatch2 = useAppStore((s) => s.applyNotesBatch2);
  const mark = useAppStore((s) => s.markSyncedNotesBatch2);
  const pathname = usePathname();
  // Only the dashboard ("Přehled" at /) is allowed to render the toast.
  // Sync logic still runs on every page so data stays consistent.
  const allowToast = isLegacySyncRoute(pathname);
  const allowRef = useRef(allowToast);
  useEffect(() => {
    allowRef.current = allowToast;
  }, [allowToast]);
  const [status, setStatus] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [report, setReport] = useState<AuditReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const triggered = useRef(false);
  // No-op status setters when we are not on the dashboard, so the toast
  // never enters a visible state from /cold-calling, /outreach, etc.
  const safeSetStatus = (s: "idle" | "loading" | "done" | "error") => {
    if (!allowRef.current && s !== "idle") return;
    setStatus(s);
  };

  useEffect(() => {
    if (!hydrated || synced || triggered.current || leads.length === 0) return;
    triggered.current = true;
    let cancelled = false;
    (async () => {
      try {
        safeSetStatus("loading");
        const res = await fetch("/seed/notes-batch-2.json");
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        const src: BatchRecord[] = await res.json();
        if (cancelled) return;

        // Lead lookup maps.
        const byDomain = new Map<string, string>();
        const byCompany = new Map<string, string>();
        const byCompanyStem = new Map<string, string>();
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

        const map: Record<
          string,
          { notes?: string | null; firstEmailDate?: string | null; email?: string | null }
        > = {};
        const unmatched: string[] = [];
        let matched = 0;
        let sourceWithNote = 0;
        let sourceWithDate = 0;
        let updatedNotes = 0;
        let updatedDates = 0;

        for (const rec of src) {
          if (!rec.key) continue;
          if (rec.note) sourceWithNote++;
          if (rec.firstEmailDate) sourceWithDate++;
          // Skip entries that have neither note nor date — nothing to apply.
          if (!rec.note && !rec.firstEmailDate && !rec.email) continue;

          const dom = normalizeDomain(rec.key);
          const stem = dom.replace(TLD_STRIP, "");
          const company = stripDia(rec.key);

          const leadId =
            byDomain.get(dom) ??
            byCompany.get(company) ??
            byCompany.get(stem) ??
            byCompanyStem.get(stem);

          if (!leadId) {
            unmatched.push(rec.raw_key ?? rec.key);
            continue;
          }
          matched++;

          const cur = leads.find((l) => l.id === leadId);
          if (!cur) continue;
          const patch: {
            notes?: string | null;
            firstEmailDate?: string | null;
            email?: string | null;
          } = {};
          if (rec.note && cur.notes !== rec.note) {
            patch.notes = rec.note;
            updatedNotes++;
          }
          if (
            rec.firstEmailDate &&
            cur.firstEmailDate !== rec.firstEmailDate
          ) {
            patch.firstEmailDate = rec.firstEmailDate;
            updatedDates++;
          }
          if (rec.email && !cur.email) patch.email = rec.email;
          if (Object.keys(patch).length > 0) map[leadId] = patch;
        }

        if (Object.keys(map).length > 0) applyNotesBatch2(map);
        mark(true);

        const auditReport: AuditReport = {
          sourceTotal: src.length,
          sourceWithNote,
          sourceWithDate,
          matched,
          updatedNotes,
          updatedDates,
          unmatched: unmatched.length,
          unmatchedKeys: unmatched.slice(0, 30),
        };
        if (!cancelled) {
          setReport(auditReport);
          safeSetStatus("done");
          console.log("[NoteSyncerV2] audit", auditReport);
          if (unmatched.length > 0)
            console.log("[NoteSyncerV2] unmatched keys (first 30):", auditReport.unmatchedKeys);
          setTimeout(() => safeSetStatus("idle"), 10000);
        }
      } catch (e) {
        console.error("[NoteSyncerV2] failed:", e);
        if (!cancelled) {
          setError(String(e));
          safeSetStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, synced, leads, applyNotesBatch2, mark]);

  if (status === "idle" || !allowToast) return null;

  return (
    <div className="fixed bottom-36 right-4 z-[100] max-w-sm rounded-lg border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl animate-fade-in">
      {status === "loading" && (
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Synchronizuji batch-2 poznámky + datumy 1. emailu…</span>
        </div>
      )}
      {status === "done" && report && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-success">
            <Check className="h-4 w-4" /> Batch-2 sync hotov
          </div>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            <li>
              Zdroj: <strong>{report.sourceTotal}</strong> záznamů ·{" "}
              <strong>{report.sourceWithNote}</strong> s poznámkou ·{" "}
              <strong>{report.sourceWithDate}</strong> s datem
            </li>
            <li>
              Spárováno: <strong className="text-foreground">{report.matched}</strong>
            </li>
            <li>
              Aktualizováno poznámek:{" "}
              <strong className="text-foreground">{report.updatedNotes}</strong> · datumů:{" "}
              <strong className="text-foreground">{report.updatedDates}</strong>
            </li>
            <li>
              Nespárováno: <strong>{report.unmatched}</strong>
              {report.unmatched > 0 && <span> (console.log)</span>}
            </li>
          </ul>
        </div>
      )}
      {status === "error" && (
        <div className="flex items-start gap-2 text-destructive">
          <X className="h-4 w-4 shrink-0" />
          <span>Batch-2 sync selhal: {error}</span>
        </div>
      )}
    </div>
  );
}
