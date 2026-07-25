"use client";

import * as React from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type Edge,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Maximize2,
  Minimize2,
  Scan,
  RotateCcw,
  Plus,
  Minus,
} from "lucide-react";
import { NODE_TYPES } from "./workflow-nodes";
import type {
  OutreachWorkflow,
  WorkflowNodeData,
} from "@/data/outreach-workflows";
import { cn } from "@/lib/utils";

const EDGE_COLORS: Record<string, string> = {
  yes: "#10b981",
  no: "#ef4444",
  a: "#8b5cf6",
  b: "#10b981",
  c: "#ef4444",
  d: "#3b82f6",
};

export function WorkflowCanvas({
  workflow,
  selectedNodeId,
  onNodeSelect,
  fullscreen,
  onToggleFullscreen,
}: {
  workflow: OutreachWorkflow;
  selectedNodeId: string | null;
  onNodeSelect: (n: Node<WorkflowNodeData> | null) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const styledEdges = React.useMemo<Edge[]>(
    () =>
      workflow.edges.map((e) => {
        const highlight = (e.data as any)?.highlight as string | undefined;
        const color = highlight ? EDGE_COLORS[highlight] : "#94a3b8";
        return {
          ...e,
          style: { stroke: color, strokeWidth: 1.75 },
          markerEnd: { type: "arrowclosed" as any, color, width: 18, height: 18 },
          labelStyle: { fontSize: 11, fontWeight: 600, fill: color },
          labelBgStyle: { fill: "hsl(var(--surface))", fillOpacity: 0.85 },
          labelBgPadding: [4, 2] as [number, number],
          labelBgBorderRadius: 4,
        };
      }),
    [workflow],
  );

  const styledNodes = React.useMemo<Node<WorkflowNodeData>[]>(
    () =>
      workflow.nodes.map((n) => ({
        ...n,
        selected: n.id === selectedNodeId,
      })),
    [workflow, selectedNodeId],
  );

  const onNodeClick: NodeMouseHandler = (_e, node) => {
    onNodeSelect(node as Node<WorkflowNodeData>);
  };

  return (
    <div className="h-full w-full overflow-hidden rounded-xl border border-border bg-surface/40">
      <ReactFlowProvider>
        <ReactFlow
          nodes={styledNodes}
          edges={styledEdges}
          nodeTypes={NODE_TYPES}
          onNodeClick={onNodeClick}
          onPaneClick={() => onNodeSelect(null)}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.25}
          maxZoom={3}
          /* Figma / Miro feel:
             - trackpad / wheel scroll = pan (free direction)
             - Cmd+wheel = zoom (zoomActivationKeyCode)
             - pinch = zoom
             - drag canvas = pan
             - mini-map pan + zoom for navigation in big workflows */
          panOnScroll
          panOnScrollMode={"free" as any}
          zoomOnScroll={false}
          zoomOnPinch
          zoomActivationKeyCode={"Meta"}
          panOnDrag
          selectionOnDrag={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="hsl(var(--border))"
          />
          <Controls
            className="!border-border !bg-popover/90 !backdrop-blur [&>button]:!border-border [&>button]:!bg-transparent [&>button]:!text-foreground"
            showInteractive={false}
          />
          <ToolbarPanel
            fullscreen={fullscreen}
            onToggleFullscreen={onToggleFullscreen}
          />
          <MiniMap
            pannable
            zoomable
            nodeStrokeWidth={2}
            className="!border !border-border !bg-popover/80 !backdrop-blur"
            nodeColor={(n) => {
              const d = (n.data as WorkflowNodeData) ?? {};
              if (d.kind === "start") return "#10b981";
              if (d.kind === "end") return "#94a3b8";
              if (d.kind === "decision") return "#f59e0b";
              if (d.kind === "wait") return "#8b5cf6";
              return "#6366f1";
            }}
          />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}

function ToolbarPanel({
  fullscreen,
  onToggleFullscreen,
}: {
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const rf = useReactFlow();
  const fit = () => rf.fitView({ padding: 0.2, duration: 400 });
  const reset = () => {
    rf.setViewport({ x: 0, y: 0, zoom: 1 }, { duration: 300 });
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 250 }), 320);
  };
  const zoomIn = () => rf.zoomIn({ duration: 200 });
  const zoomOut = () => rf.zoomOut({ duration: 200 });

  return (
    <Panel position="top-right" className="!m-3">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-popover/90 p-1 backdrop-blur shadow-lg">
        <ToolbarBtn onClick={zoomOut} title="Oddálit">
          <Minus className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn onClick={zoomIn} title="Přiblížit">
          <Plus className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <Divider />
        <ToolbarBtn onClick={fit} title="Fit Workflow">
          <Scan className="h-3.5 w-3.5" />
          <span className="text-xs">Fit</span>
        </ToolbarBtn>
        <ToolbarBtn onClick={reset} title="Reset zoom (1:1)">
          <RotateCcw className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <Divider />
        <ToolbarBtn
          onClick={onToggleFullscreen}
          title={fullscreen ? "Ukončit fullscreen (Esc)" : "Fullscreen"}
        >
          {fullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
          <span className="text-xs">
            {fullscreen ? "Zavřít" : "Fullscreen"}
          </span>
        </ToolbarBtn>
      </div>
    </Panel>
  );
}

function ToolbarBtn({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        "flex items-center gap-1 rounded-md px-2 py-1 text-foreground transition-colors hover:bg-surface-muted",
      )}
    />
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px bg-border" />;
}
