"use client";

import * as React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Building2, Database, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RoadmapNodeData } from "@/data/business-roadmap";

/**
 * Large company card. One per business; databases branch from its right
 * side. Accent colour drives the gradient + edge stroke.
 */
function CompanyNode({ data, selected }: NodeProps<Node<RoadmapNodeData>>) {
  if (data.kind !== "company") return null;
  const { company } = data;
  return (
    <div
      className={cn(
        "relative w-[360px] rounded-2xl border bg-white p-5 shadow-xl transition-all",
        "border-gray-200/80",
        selected && "ring-4 ring-offset-2",
      )}
      style={selected ? { ["--tw-ring-color" as any]: company.accent } : undefined}
    >
      <div
        className="absolute inset-x-0 top-0 h-1 rounded-t-2xl"
        style={{ background: company.accent }}
      />
      <div className="flex items-start gap-3">
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white shadow-md"
          style={{ background: company.accent }}
        >
          <Building2 className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h3
            className="text-xl font-extrabold tracking-tight"
            style={{ color: company.accent }}
          >
            {company.name}
          </h3>
          {company.tagline && (
            <p className="mt-0.5 text-[12px] leading-snug text-gray-500">
              {company.tagline}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-gray-500">
        <Database className="h-3 w-3" />
        <span>
          {company.databases.length}{" "}
          {company.databases.length === 1
            ? "databáze"
            : company.databases.length < 5
              ? "databáze"
              : "databází"}
        </span>
        <span className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-medium text-gray-400 transition-colors group-hover:text-gray-600">
          Detail <ChevronRight className="h-3 w-3" />
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        style={{ background: company.accent, width: 8, height: 8, border: "2px solid white" }}
      />
    </div>
  );
}

/**
 * Smaller pill for each database (sheet). Colour-matched to the parent
 * company; clickable for detail.
 */
function DatabaseNode({ data, selected }: NodeProps<Node<RoadmapNodeData>>) {
  if (data.kind !== "database") return null;
  const { database, accent } = data;
  return (
    <div
      className={cn(
        "relative min-w-[260px] max-w-[300px] rounded-xl border bg-white p-3.5 shadow-md transition-all hover:-translate-y-px hover:shadow-lg",
        "border-gray-200",
        selected && "ring-4 ring-offset-2",
      )}
      style={selected ? { ["--tw-ring-color" as any]: accent } : undefined}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: accent, width: 8, height: 8, border: "2px solid white" }}
      />
      <div className="flex items-start gap-2.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white"
          style={{ background: accent }}
        >
          <Database className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-gray-900">
            {database.name}
          </p>
          <p className="line-clamp-2 text-[11px] text-gray-500">
            {database.description}
          </p>
        </div>
      </div>
    </div>
  );
}

export const ROADMAP_NODE_TYPES = {
  company: CompanyNode,
  database: DatabaseNode,
};
