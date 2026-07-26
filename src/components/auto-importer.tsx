"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isLegacySyncRoute } from "@/components/legacy/legacy-sync-routes";
import { Loader2 } from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { parseCsvText } from "@/lib/spreadsheet";

/**
 * One-time seed of the OUTREACH LEADY dataset shipped at
 * /public/seed/outreach-leady.csv. Runs after store hydration and
 * sets `seededOutreach` so it never repeats. Shows a tiny toast while
 * the import is in flight.
 */
export function AutoImporter() {
  const hydrated = useHydrated();
  const seeded = useAppStore((s) => s.seededOutreach);
  const importLeads = useAppStore((s) => s.importLeads);
  const markSeeded = useAppStore((s) => s.markSeededOutreach);
  const pathname = usePathname();
  const allowToast = isLegacySyncRoute(pathname);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  const [count, setCount] = useState(0);
  const triggered = useRef(false);

  useEffect(() => {
    if (!hydrated || seeded || triggered.current) return;
    triggered.current = true;
    let cancelled = false;
    (async () => {
      try {
        setStatus("loading");
        const res = await fetch("/seed/outreach-leady.csv");
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        const text = await res.text();
        if (cancelled) return;
        const rows = parseCsvText(text);
        if (cancelled) return;
        const added = importLeads(rows).length;
        markSeeded(true);
        setCount(added);
        setStatus("done");
        // hide the toast after a moment
        setTimeout(() => setStatus("idle"), 3500);
      } catch (e) {
        console.error("AutoImporter failed:", e);
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, seeded, importLeads, markSeeded]);

  if (status === "idle" || status === "error" || !allowToast) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex items-center gap-2.5 rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-xl animate-fade-in">
      {status === "loading" && (
        <>
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Importuji leady z OUTREACH LEADY…</span>
        </>
      )}
      {status === "done" && (
        <>
          <span className="grid h-4 w-4 place-items-center rounded-full bg-success text-[10px] font-bold text-success-foreground">
            ✓
          </span>
          <span>
            Naimportováno <strong>{count.toLocaleString("cs-CZ")}</strong>{" "}
            leadů.
          </span>
        </>
      )}
    </div>
  );
}
