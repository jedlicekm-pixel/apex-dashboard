"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  FileText,
  Gauge,
  HelpCircle,
  Sparkles,
  X,
} from "lucide-react";
import type { Node } from "@xyflow/react";
import type { WorkflowNodeData } from "@/data/outreach-workflows";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function StepDetailPanel({
  node,
  onClose,
}: {
  node: Node<WorkflowNodeData> | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {node && (
        <motion.aside
          initial={{ x: "100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 36 }}
          className="absolute right-0 top-0 z-20 flex h-full w-full max-w-[380px] flex-col border-l border-border bg-surface/95 backdrop-blur-xl shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border p-5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {kindLabel(node.data.kind)}
              </p>
              <h3 className="mt-1 text-lg font-semibold leading-tight">
                {node.data.label}
              </h3>
              {node.data.status && (
                <Badge className="mt-2 border-transparent bg-primary/15 font-mono tracking-wider text-primary">
                  {node.data.status}
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="icon-sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {node.data.detail?.why && (
              <Field icon={<HelpCircle className="h-4 w-4" />} label="Proč se to dělá">
                {node.data.detail.why}
              </Field>
            )}
            {node.data.detail?.when && (
              <Field icon={<Calendar className="h-4 w-4" />} label="Kdy se to dělá">
                {node.data.detail.when}
              </Field>
            )}
            {node.data.detail?.contents && (
              <Field icon={<FileText className="h-4 w-4" />} label="Co krok obsahuje">
                {node.data.detail.contents}
              </Field>
            )}
            {node.data.detail?.kpi && (
              <Field icon={<Gauge className="h-4 w-4" />} label="KPI">
                {node.data.detail.kpi}
              </Field>
            )}
            {node.data.detail?.expected && (
              <Field icon={<CheckCircle2 className="h-4 w-4" />} label="Očekávaný výsledek">
                {node.data.detail.expected}
              </Field>
            )}
            {!node.data.detail && (
              <div className="flex items-start gap-2 rounded-lg border border-dashed border-border bg-surface-muted/30 p-4 text-sm text-muted-foreground">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Pro tento krok zatím není doplněn detail. Lze ho doplnit v{" "}
                  <code className="rounded bg-surface-muted px-1 font-mono text-xs">
                    src/data/outreach-workflows.ts
                  </code>
                  .
                </p>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function kindLabel(k: WorkflowNodeData["kind"]) {
  return {
    start: "Vstup",
    action: "Akce",
    decision: "Rozhodnutí",
    wait: "Čekání",
    end: "Konec / status",
  }[k];
}

function Field({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="text-sm leading-relaxed">{children}</p>
    </div>
  );
}
