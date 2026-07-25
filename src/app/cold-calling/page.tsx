"use client";

import * as React from "react";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Spreadsheet } from "@/components/cold-calling/spreadsheet";
import { ImportDialog } from "@/components/cold-calling/import-dialog";
import { LeadDetailPanel } from "@/components/cold-calling/lead-detail-panel";
import { SheetTabs } from "@/components/cold-calling/sheet-tabs";
import { useAppStore } from "@/store/use-app-store";
import { useUIStore } from "@/store/use-ui-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function ColdCallingInner() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const leadParam = params.get("lead");
  const importLeads = useAppStore((s) => s.importLeads);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const setSidebar = useUIStore((s) => s.setSidebar);
  const [importOpen, setImportOpen] = React.useState(false);
  const [openLead, setOpenLead] = React.useState<string | null>(null);
  const [fullscreen, setFullscreen] = React.useState(false);

  React.useEffect(() => {
    if (leadParam) setOpenLead(leadParam);
  }, [leadParam]);

  React.useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const closeLead = () => {
    setOpenLead(null);
    if (leadParam) router.replace("/cold-calling");
  };

  if (!hydrated) {
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="ml-auto h-9 w-28" />
        </div>
        <Skeleton className="h-[70vh] w-full" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-background p-2"
          : "flex h-[calc(100vh-8rem)] flex-col",
      )}
    >
      <div className="mb-1 flex items-center gap-1.5 self-end">
        <button
          onClick={() => setSidebar(!sidebarCollapsed)}
          className="flex h-7 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2 text-[11px] text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
          title={sidebarCollapsed ? "Rozbalit sidebar" : "Sbalit sidebar pro více místa"}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
          {sidebarCollapsed ? "Rozbalit sidebar" : "Expand Table"}
        </button>
        <button
          onClick={() => setFullscreen((v) => !v)}
          className="flex h-7 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2 text-[11px] text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
          title={fullscreen ? "Ukončit fullscreen (Esc)" : "Otevřít fullscreen spreadsheet"}
        >
          {fullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
          {fullscreen ? "Zavřít fullscreen" : "Fullscreen Spreadsheet"}
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <Spreadsheet
          onOpenLead={setOpenLead}
          onImportClick={() => setImportOpen(true)}
        />
      </div>
      <SheetTabs />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={(rows) => importLeads(rows)}
      />
      <LeadDetailPanel leadId={openLead} onClose={closeLead} />
    </div>
  );
}

export default function ColdCallingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
      <ColdCallingInner />
    </Suspense>
  );
}
