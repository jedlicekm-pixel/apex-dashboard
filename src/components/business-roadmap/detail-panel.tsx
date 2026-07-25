"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  Database,
  X,
  Hash,
  Clock,
  StickyNote,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { RoadmapNodeData } from "@/data/business-roadmap";

export function RoadmapDetailPanel({
  data,
  onClose,
}: {
  data: RoadmapNodeData | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {data && (
        <motion.aside
          initial={{ x: 380, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 380, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className="absolute right-0 top-0 z-20 flex h-full w-[360px] flex-col border-l border-border bg-popover shadow-2xl"
        >
          <header className="flex items-start justify-between gap-3 border-b border-border p-4">
            {data.kind === "company" ? (
              <div className="flex items-start gap-3">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow"
                  style={{ background: data.company.accent }}
                >
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Firma
                  </p>
                  <h2
                    className="text-lg font-bold tracking-tight"
                    style={{ color: data.company.accent }}
                  >
                    {data.company.name}
                  </h2>
                  {data.company.tagline && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {data.company.tagline}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow"
                  style={{ background: data.accent }}
                >
                  <Database className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Databáze
                  </p>
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    {data.database.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {data.database.description}
                  </p>
                </div>
              </div>
            )}
            <button
              onClick={onClose}
              className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label="Zavřít detail"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
            {data.kind === "company" && (
              <div className="space-y-3">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Databáze ({data.company.databases.length})
                </p>
                <ul className="space-y-2">
                  {data.company.databases.map((db) => (
                    <li
                      key={db.id}
                      className="flex items-start gap-2.5 rounded-lg border border-border bg-surface/40 p-2.5"
                    >
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-white"
                        style={{ background: data.company.accent }}
                      >
                        <Database className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold">
                          {db.name}
                        </p>
                        <p className="line-clamp-2 text-[11px] text-muted-foreground">
                          {db.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.kind === "database" && (
              <>
                <DetailRow
                  icon={Hash}
                  label="Počet leadů"
                  value={
                    data.database.leadCount !== undefined
                      ? data.database.leadCount.toLocaleString("cs-CZ")
                      : "—"
                  }
                />
                <DetailRow
                  icon={Clock}
                  label="Poslední aktivita"
                  value={data.database.lastActivity ?? "—"}
                />
                {data.database.pipeline && (
                  <DetailRow
                    icon={Tag}
                    label="Pipeline"
                    value={data.database.pipeline}
                  />
                )}
                {data.database.note && (
                  <div className="rounded-lg border border-border bg-surface/40 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      <StickyNote className="h-3 w-3" /> Poznámka
                    </div>
                    <p className="text-[13px] leading-relaxed text-foreground">
                      {data.database.note}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className={cn("flex items-start gap-3 rounded-lg p-2")}>
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="text-[13px] font-semibold text-foreground">{value}</p>
      </div>
    </div>
  );
}
