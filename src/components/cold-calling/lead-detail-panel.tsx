"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  Globe,
  Mail,
  MessageSquarePlus,
  Phone,
  PhoneCall,
  Plus,
  Tag,
  Users,
  X,
} from "lucide-react";
import { Lead } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/store/use-app-store";
import { LEAD_STATUSES, PRIORITIES, STATUS_STYLE } from "@/lib/lead-meta";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { cn, formatDate, relativeDate } from "@/lib/utils";

const ACTIVITY_ICON: Record<string, React.ReactNode> = {
  call: <PhoneCall className="h-3.5 w-3.5" />,
  email: <Mail className="h-3.5 w-3.5" />,
  meeting: <Users className="h-3.5 w-3.5" />,
  note: <MessageSquarePlus className="h-3.5 w-3.5" />,
  status: <Tag className="h-3.5 w-3.5" />,
};

export function LeadDetailPanel({
  leadId,
  onClose,
}: {
  leadId: string | null;
  onClose: () => void;
}) {
  const lead = useAppStore((s) => s.leads.find((l) => l.id === leadId));
  const updateLead = useAppStore((s) => s.updateLead);
  const addActivity = useAppStore((s) => s.addLeadActivity);
  const [activityText, setActivityText] = React.useState("");
  const [activityType, setActivityType] = React.useState("call");
  const [tagInput, setTagInput] = React.useState("");

  const logActivity = () => {
    if (!lead || !activityText.trim()) return;
    addActivity(lead.id, activityText.trim(), activityType);
    setActivityText("");
  };

  const addTag = () => {
    if (!lead || !tagInput.trim()) return;
    const t = tagInput.trim().toLowerCase();
    if (!lead.tags.includes(t))
      updateLead(lead.id, { tags: [...lead.tags, t] });
    setTagInput("");
  };

  return (
    <AnimatePresence>
      {lead && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 38 }}
            className="fixed right-0 top-0 z-50 flex h-screen w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border p-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary/80 to-violet-500 text-sm font-semibold text-primary-foreground">
                    {lead.company.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold leading-tight">
                      {lead.company}
                    </h3>
                    {lead.website && (
                      <a
                        href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 truncate text-xs text-muted-foreground hover:text-primary"
                      >
                        <Globe className="h-3 w-3" />
                        {lead.website.replace(/^https?:\/\//, "")}
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Quick contact */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${lead.phone}`}
                  className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-sm transition-colors hover:border-primary/40"
                >
                  <Phone className="h-4 w-4 text-primary" />
                  <span className="truncate">{lead.phone || "Přidat telefon"}</span>
                </a>
                <a
                  href={`mailto:${lead.email}`}
                  className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-sm transition-colors hover:border-primary/40"
                >
                  <Mail className="h-4 w-4 text-primary" />
                  <span className="truncate">{lead.email || "Přidat e-mail"}</span>
                </a>
              </div>

              {/* Status / Priority / Next action */}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Stav">
                  <Select
                    value={lead.status}
                    onValueChange={(v) => {
                      updateLead(lead.id, { status: v as Lead["status"] });
                      addActivity(
                        lead.id,
                        `Stav změněn na ${STATUS_LABEL[v as Lead["status"]]}`,
                        "status",
                      );
                    }}
                  >
                    <SelectTrigger>
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            STATUS_STYLE[lead.status].dot,
                          )}
                        />
                        <SelectValue />
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Priorita">
                  <Select
                    value={lead.priority}
                    onValueChange={(v) =>
                      updateLead(lead.id, { priority: v as Lead["priority"] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label="Další akce / follow-up">
                <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 px-3 py-2">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  <input
                    type="date"
                    value={lead.nextFollowUp ?? ""}
                    onChange={(e) =>
                      updateLead(lead.id, {
                        nextFollowUp: e.target.value || null,
                      })
                    }
                    className="w-full bg-transparent text-sm outline-none [color-scheme:dark]"
                  />
                  {lead.nextFollowUp && (
                    <Badge variant="secondary">
                      {relativeDate(lead.nextFollowUp)}
                    </Badge>
                  )}
                </div>
              </Field>

              {/* Tags */}
              <Field label="Štítky">
                <div className="flex flex-wrap items-center gap-1.5">
                  {lead.tags.map((t) => (
                    <Badge
                      key={t}
                      variant="secondary"
                      className="cursor-pointer hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        updateLead(lead.id, {
                          tags: lead.tags.filter((x) => x !== t),
                        })
                      }
                    >
                      {t} <X className="h-3 w-3" />
                    </Badge>
                  ))}
                  <div className="flex items-center gap-1">
                    <Input
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addTag()}
                      placeholder="Přidat štítek"
                      className="h-7 w-28 text-xs"
                    />
                  </div>
                </div>
              </Field>

              {/* Notes */}
              <Field label="Poznámky">
                <Textarea
                  value={lead.notes}
                  onChange={(e) => updateLead(lead.id, { notes: e.target.value })}
                  placeholder="Poznámky k účtu, kontext, rozhodovači…"
                  className="min-h-[90px] text-sm"
                />
              </Field>

              {/* Log activity */}
              <Field label="Zaznamenat aktivitu">
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Select value={activityType} onValueChange={setActivityType}>
                      <SelectTrigger className="w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="call">Hovor</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="meeting">Schůzka</SelectItem>
                        <SelectItem value="note">Poznámka</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      value={activityText}
                      onChange={(e) => setActivityText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && logActivity()}
                      placeholder="Co se stalo?"
                      className="flex-1"
                    />
                    <Button size="icon" onClick={logActivity}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Field>

              {/* Timeline */}
              <Field label="Časová osa aktivity">
                <div className="relative space-y-3 pl-2">
                  {lead.activity.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      Zatím žádná aktivita. Zaznamenej první kontakt výše.
                    </p>
                  )}
                  {lead.activity.map((a, i) => (
                    <div key={a.id} className="relative flex gap-3">
                      <div className="flex flex-col items-center">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border bg-surface text-muted-foreground">
                          {ACTIVITY_ICON[a.type] ?? ACTIVITY_ICON.note}
                        </span>
                        {i < lead.activity.length - 1 && (
                          <span className="my-0.5 w-px flex-1 bg-border" />
                        )}
                      </div>
                      <div className="pb-1">
                        <p className="text-sm leading-snug">{a.text}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(a.at)} · {relativeDate(a.at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </Field>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}
