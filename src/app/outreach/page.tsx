"use client";

import * as React from "react";
import {
  ArrowLeft,
  Linkedin,
  Mail,
  MessageCircle,
  PhoneCall,
  Send,
  Workflow,
} from "lucide-react";
import type { Node } from "@xyflow/react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatsBar } from "@/components/outreach/stats-bar";
import { WorkflowCanvas } from "@/components/outreach/workflow-canvas";
import { StepDetailPanel } from "@/components/outreach/step-detail-panel";
import {
  ALL_WORKFLOWS,
  type OutreachWorkflow,
  type WorkflowNodeData,
} from "@/data/outreach-workflows";
import { cn } from "@/lib/utils";

const ICONS = {
  phone: PhoneCall,
  mail: Mail,
  linkedin: Linkedin,
  message: MessageCircle,
  send: Send,
} as const;

const FUTURE_SYSTEMS = [
  { id: "linkedin", name: "LinkedIn Outreach", icon: "linkedin" as const },
  { id: "sms", name: "SMS Outreach", icon: "message" as const },
  { id: "whatsapp", name: "WhatsApp Outreach", icon: "message" as const },
  { id: "direct-mail", name: "Direct Mail", icon: "send" as const },
  { id: "referral", name: "Referral Outreach", icon: "send" as const },
];

export default function OutreachSystemPage() {
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [selectedNode, setSelectedNode] =
    React.useState<Node<WorkflowNodeData> | null>(null);
  const [fullscreen, setFullscreen] = React.useState(false);

  const active = ALL_WORKFLOWS.find((w) => w.id === activeId) ?? null;

  React.useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Outreach systém"
        description="Interní playbook — všechny outreach scénáře, kroky a navazující akce na jednom místě."
        actions={
          active && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveId(null);
                setSelectedNode(null);
              }}
            >
              <ArrowLeft className="h-4 w-4" /> Zpět na přehled
            </Button>
          )
        }
      />

      <StatsBar />

      {!active && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {ALL_WORKFLOWS.map((w) => (
              <SystemCard
                key={w.id}
                workflow={w}
                onOpen={() => setActiveId(w.id)}
              />
            ))}
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Připravené k přidání
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {FUTURE_SYSTEMS.map((s) => {
                const Icon = ICONS[s.icon];
                return (
                  <Card
                    key={s.id}
                    className="flex items-center gap-2.5 p-3 opacity-60"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface-muted text-muted-foreground">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        Brzy
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {active && (
        <div
          className={
            fullscreen
              ? "fixed inset-0 z-50 bg-background p-3"
              : "relative h-[calc(100vh-19rem)] min-h-[520px] overflow-hidden rounded-xl"
          }
        >
          <div className="relative h-full w-full overflow-hidden rounded-xl">
            <WorkflowCanvas
              workflow={active}
              selectedNodeId={selectedNode?.id ?? null}
              onNodeSelect={setSelectedNode}
              fullscreen={fullscreen}
              onToggleFullscreen={() => setFullscreen((v) => !v)}
            />
            <StepDetailPanel
              node={selectedNode}
              onClose={() => setSelectedNode(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SystemCard({
  workflow,
  onOpen,
}: {
  workflow: OutreachWorkflow;
  onOpen: () => void;
}) {
  const Icon = ICONS[workflow.icon];
  const ends = workflow.nodes.filter((n) => n.data.kind === "end").length;
  const decisions = workflow.nodes.filter((n) => n.data.kind === "decision").length;
  const actions = workflow.nodes.filter((n) => n.data.kind === "action").length;

  return (
    <Card
      onClick={onOpen}
      className={cn(
        "group relative cursor-pointer overflow-hidden p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40",
      )}
    >
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/10 blur-3xl transition-opacity group-hover:opacity-100" />
      <div className="relative flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30">
            <Icon className="h-6 w-6" />
          </span>
          <div>
            <h3 className="text-base font-semibold">{workflow.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {workflow.description}
            </p>
          </div>
        </div>
        <Workflow className="h-5 w-5 text-muted-foreground opacity-50 transition-opacity group-hover:opacity-100" />
      </div>

      <div className="relative mt-4 flex flex-wrap gap-1.5">
        <Badge variant="secondary">{actions} akcí</Badge>
        <Badge variant="secondary">{decisions} rozhodnutí</Badge>
        <Badge variant="secondary">{ends} výstupů</Badge>
      </div>

      <p className="relative mt-3 text-[12px] text-muted-foreground">
        Klikni pro otevření interaktivní mapy →
      </p>
    </Card>
  );
}
