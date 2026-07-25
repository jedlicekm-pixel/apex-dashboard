"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import type { Node } from "@xyflow/react";
import { PageHeader } from "@/components/layout/page-header";
import { RoadmapCanvas } from "@/components/business-roadmap/roadmap-canvas";
import { RoadmapDetailPanel } from "@/components/business-roadmap/detail-panel";
import {
  COMPANIES,
  type RoadmapNodeData,
} from "@/data/business-roadmap";

export default function BusinessRoadmapPage() {
  const [selected, setSelected] =
    React.useState<Node<RoadmapNodeData> | null>(null);
  const [fullscreen, setFullscreen] = React.useState(false);

  React.useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const totalDbs = COMPANIES.reduce((acc, c) => acc + c.databases.length, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business roadmap"
        description="Vizuální přehled firem, projektů a jejich databází. Klikni na uzel pro detail."
      />

      <div className="flex flex-wrap items-center gap-2">
        {COMPANIES.map((c) => (
          <span
            key={c.id}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-popover px-3 py-1 text-[12px] font-semibold shadow-sm"
            style={{ color: c.accent }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: c.accent }}
            />
            {c.name}
            <span className="text-[10px] font-normal text-muted-foreground">
              {c.databases.length}{" "}
              {c.databases.length === 1 ? "DB" : "DBs"}
            </span>
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Building2 className="h-3 w-3" />
          {COMPANIES.length} firem · {totalDbs} databází
        </span>
      </div>

      <div
        className={
          fullscreen
            ? "fixed inset-0 z-50 bg-background p-3"
            : "relative h-[calc(100vh-15rem)] min-h-[560px] overflow-hidden rounded-xl"
        }
      >
        <div className="relative h-full w-full overflow-hidden rounded-xl">
          <RoadmapCanvas
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
            fullscreen={fullscreen}
            onToggleFullscreen={() => setFullscreen((v) => !v)}
          />
          <RoadmapDetailPanel
            data={(selected?.data as RoadmapNodeData) ?? null}
            onClose={() => setSelected(null)}
          />
        </div>
      </div>
    </div>
  );
}
