"use client";

import * as React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  Clock,
  Flag,
  Play,
  Square,
  GitBranch,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkflowNodeData } from "@/data/outreach-workflows";

const TONE_BG: Record<NonNullable<WorkflowNodeData["tone"]>, string> = {
  emerald: "bg-emerald-500",
  sky: "bg-sky-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
  blue: "bg-blue-500",
  purple: "bg-purple-600",
};

type FlowNode = NodeProps<Node<WorkflowNodeData, "step">>;

export function StepNode({ data, selected }: FlowNode) {
  const { kind, label, status, tone } = data;

  const ring = selected ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "";

  if (kind === "start") {
    return (
      <NodeShell selected={selected}>
        <div className={cn("flex items-center gap-2 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-lg", ring)}>
          <Play className="h-4 w-4" fill="white" />
          {label}
        </div>
        <Handles kind={kind} />
      </NodeShell>
    );
  }

  if (kind === "end") {
    const bg = tone ? TONE_BG[tone] : "bg-slate-500";
    return (
      <NodeShell selected={selected}>
        <div className={cn("flex w-[220px] flex-col items-center gap-1 rounded-xl border border-white/20 px-4 py-3 text-white shadow-lg", bg, ring)}>
          <Flag className="h-4 w-4 opacity-90" />
          <p className="text-center text-[12px] leading-tight opacity-90">{label}</p>
          {status && (
            <p className="mt-1 rounded bg-black/25 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider">
              {status}
            </p>
          )}
        </div>
        <Handles kind={kind} />
      </NodeShell>
    );
  }

  if (kind === "decision") {
    return (
      <NodeShell selected={selected}>
        <div
          className={cn(
            "flex w-[240px] items-center gap-2 rounded-xl border-2 border-amber-400/70 bg-gradient-to-br from-amber-50 to-amber-100 px-4 py-3 text-amber-900 shadow-md dark:border-amber-400/40 dark:from-amber-500/15 dark:to-amber-600/15 dark:text-amber-200",
            ring,
          )}
        >
          <GitBranch className="h-4 w-4 shrink-0" />
          <p className="text-[13px] font-semibold leading-tight">{label}</p>
        </div>
        <Handles kind={kind} />
      </NodeShell>
    );
  }

  if (kind === "wait") {
    return (
      <NodeShell selected={selected}>
        <div
          className={cn(
            "flex w-[200px] items-center gap-2 rounded-xl border border-dashed border-violet-400/60 bg-violet-50/60 px-4 py-2.5 text-violet-700 dark:border-violet-400/40 dark:bg-violet-500/10 dark:text-violet-300",
            ring,
          )}
        >
          <Clock className="h-4 w-4" />
          <p className="text-[12.5px] font-medium">{label}</p>
        </div>
        <Handles kind={kind} />
      </NodeShell>
    );
  }

  // action
  return (
    <NodeShell selected={selected}>
      <div
        className={cn(
          "relative w-[240px] rounded-xl border border-border bg-card p-3 shadow-sm transition-colors hover:border-primary/50",
          ring,
        )}
      >
        <div className="absolute left-0 top-0 h-full w-1 rounded-l-xl bg-primary" />
        <div className="flex items-start gap-2 pl-2">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-primary/15 text-primary">
            <Square className="h-2.5 w-2.5" fill="currentColor" />
          </span>
          <p className="text-[13px] font-semibold leading-tight">{label}</p>
        </div>
      </div>
      <Handles kind={kind} />
    </NodeShell>
  );
}

function NodeShell({
  children,
  selected,
}: {
  children: React.ReactNode;
  selected?: boolean;
}) {
  return <div className={cn("relative", selected && "z-10")}>{children}</div>;
}

function Handles({ kind }: { kind: WorkflowNodeData["kind"] }) {
  return (
    <>
      {kind !== "start" && (
        <Handle
          type="target"
          position={Position.Top}
          className="!h-2 !w-2 !border-0 !bg-muted-foreground/60"
        />
      )}
      {kind !== "end" && (
        <Handle
          type="source"
          position={Position.Bottom}
          className="!h-2 !w-2 !border-0 !bg-muted-foreground/60"
        />
      )}
    </>
  );
}

export const NODE_TYPES = { step: StepNode };
