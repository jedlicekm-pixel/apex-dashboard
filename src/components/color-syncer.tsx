"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isLegacySyncRoute } from "@/components/legacy/legacy-sync-routes";
import { Check, Loader2, X } from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";

interface SourceRecord {
  key: string;
  pipeline: string;
}

interface AuditReport {
  sourceTotal: number;
  matched: number;
  updated: number;
  unmatched: number;
  poslatEmail: number;
  nezveda: number;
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
 * One-shot synchronisation of pipeline labels from the bundled
 * /public/seed/pipeline-sync.json (extracted from cell background colours).
 *
 *  - Matches by normalised domain FIRST, falls back to company name
 *  - Sets lead.pipeline to the source value when matched
 *  - Never adds new leads — only labels existing ones
 *  - Runs once; flag persists
 */
export function ColorSyncer() {
  const hydrated = useHydrated();
  const synced = useAppStore((s) => s.syncedPipelines);
  const leads = useAppStore((s) => s.leads);
  const apply = useAppStore((s) => s.applyPipelineMap);
  const mark = useAppStore((s) => s.markSyncedPipelines);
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
        const res = await fetch("/seed/pipeline-sync.json");
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        const src: SourceRecord[] = await res.json();
        if (cancelled) return;

        // Build lookup maps from app leads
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

        const pipelineMap: Record<string, string> = {};
        let matched = 0;
        let updated = 0;
        let unmatched = 0;
        let poslatEmail = 0;
        let nezveda = 0;

        for (const rec of src) {
          if (!rec.key || !rec.pipeline) continue;
          const dom = normalizeDomain(rec.key);
          const stem = dom.replace(TLD_STRIP, "");
          const company = stripDia(rec.key);
          const leadId =
            byDomain.get(dom) ??
            byCompany.get(company) ??
            byCompany.get(stem) ??
            byCompanyStem.get(stem);
          if (!leadId) {
            unmatched++;
            continue;
          }
          matched++;
          if (rec.pipeline === "POSLAT EMAIL") poslatEmail++;
          else if (rec.pipeline === "NEZVEDÁ") nezveda++;
          const cur = leads.find((l) => l.id === leadId);
          if (cur && cur.pipeline !== rec.pipeline) {
            pipelineMap[leadId] = rec.pipeline;
            updated++;
          }
        }

        if (Object.keys(pipelineMap).length > 0) apply(pipelineMap);
        mark(true);

        const r: AuditReport = {
          sourceTotal: src.length,
          matched,
          updated,
          unmatched,
          poslatEmail,
          nezveda,
        };
        if (!cancelled) {
          setReport(r);
          setStatus("done");
          console.log("[ColorSyncer] audit", r);
          setTimeout(() => setStatus("idle"), 9000);
        }
      } catch (e) {
        console.error("[ColorSyncer] failed:", e);
        if (!cancelled) {
          setError(String(e));
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, synced, leads, apply, mark]);

  if (status === "idle" || !allowToast) return null;

  return (
    <div className="fixed bottom-36 right-4 z-[100] max-w-sm rounded-lg border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl animate-fade-in">
      {status === "loading" && (
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Přiřazuji pipelines podle barev…</span>
        </div>
      )}
      {status === "done" && report && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-success">
            <Check className="h-4 w-4" /> Pipelines přiřazeny
          </div>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            <li>
              Zdroj: <strong>{report.sourceTotal}</strong> obarvených záznamů
            </li>
            <li>
              <span className="inline-block h-2 w-2 rounded-full bg-purple-600 align-middle" />{" "}
              POSLAT EMAIL: <strong className="text-foreground">{report.poslatEmail}</strong>
            </li>
            <li>
              <span className="inline-block h-2 w-2 rounded-full bg-cyan-500 align-middle" />{" "}
              NEZVEDÁ: <strong className="text-foreground">{report.nezveda}</strong>
            </li>
            <li>
              Spárováno: <strong className="text-foreground">{report.matched}</strong> ·
              aktualizováno: <strong className="text-foreground">{report.updated}</strong> ·
              nespárováno: <strong>{report.unmatched}</strong>
            </li>
            <li className="pt-1 text-[10px]">
              Všechny leady zůstávají v ALL LEADS · pipeline-views jsou jen filtry
            </li>
          </ul>
        </div>
      )}
      {status === "error" && (
        <div className="flex items-start gap-2 text-destructive">
          <X className="h-4 w-4 shrink-0" />
          <span>Pipeline sync selhal: {error}</span>
        </div>
      )}
    </div>
  );
}
