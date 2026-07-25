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
  type Edge,
  type Node,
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
import { ROADMAP_NODE_TYPES } from "./roadmap-nodes";
import {
  buildRoadmapGraph,
  COMPANIES,
  type RoadmapNodeData,
} from "@/data/business-roadmap";
import { cn } from "@/lib/utils";

export function RoadmapCanvas({
  selectedId,
  onSelect,
  fullscreen,
  onToggleFullscreen,
}: {
  selectedId: string | null;
  onSelect: (n: Node<RoadmapNodeData> | null) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  const { nodes: rawNodes, edges } = React.useMemo(
    () => buildRoadmapGraph(COMPANIES),
    [],
  );

  const nodes = React.useMemo<Node<RoadmapNodeData>[]>(
    () =>
      rawNodes.map((n) => ({
        ...n,
        selected: n.id === selectedId,
      })),
    [rawNodes, selectedId],
  );

  const onNodeClick: NodeMouseHandler = (_e, node) => {
    onSelect(node as Node<RoadmapNodeData>);
  };

  return (
    <div className="h-full w-full overflow-hidden rounded-xl border border-border bg-surface/40">
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges as Edge[]}
          nodeTypes={ROADMAP_NODE_TYPES}
          onNodeClick={onNodeClick}
          onPaneClick={() => onSelect(null)}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          minZoom={0.2}
          maxZoom={3}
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
              const d = (n.data as RoadmapNodeData) ?? null;
              if (!d) return "#94a3b8";
              if (d.kind === "company") return d.company.accent;
              return d.accent;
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
  const fit = () => rf.fitView({ padding: 0.25, duration: 400 });
  const reset = () => {
    rf.setViewport({ x: 0, y: 0, zoom: 1 }, { duration: 300 });
    setTimeout(() => rf.fitView({ padding: 0.25, duration: 250 }), 320);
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
        <ToolbarBtn onClick={fit} title="Fit Roadmap">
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
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px bg-border" />;
}
