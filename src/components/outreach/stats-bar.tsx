"use client";

import {
  CalendarClock,
  MailOpen,
  PhoneCall,
  PhoneOff,
  Repeat,
  Send,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { getLeadTag } from "@/lib/lead-tags";
import { cn } from "@/lib/utils";

interface Stat {
  label: string;
  value: number;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function StatsBar() {
  const leads = useAppStore((s) => s.leads);

  // Derive from current lead state — single source of truth.
  let coldCalls = 0;
  let emailsSent = 0;
  let followUps = 0;
  let meetings = 0;
  let rejected = 0;
  let callbacks = 0;
  let noResponse = 0;

  for (const l of leads) {
    coldCalls++;
    if (l.status === "Contacted") emailsSent++;
    if (l.status === "Follow-up") followUps++;
    if (l.status === "Meeting") meetings++;
    if (l.status === "Lost") rejected++;
    const tag = getLeadTag(l)?.key;
    if (tag === "Callback") callbacks++;
    if (tag === "Nezvedá") noResponse++;
    if (tag === "Nemá zájem") rejected++;
    if (tag === "Schůzka") meetings++;
    if (tag === "RDY") emailsSent++;
  }

  const stats: Stat[] = [
    { label: "Cold Calls", value: coldCalls, accent: "245 80% 66%", icon: PhoneCall },
    { label: "Emails Sent", value: emailsSent, accent: "190 80% 55%", icon: Send },
    { label: "Follow-ups", value: followUps, accent: "38 95% 58%", icon: Repeat },
    { label: "Meetings Booked", value: meetings, accent: "152 58% 48%", icon: CalendarClock },
    { label: "Rejected", value: rejected, accent: "0 72% 58%", icon: X },
    { label: "Callbacks", value: callbacks, accent: "25 95% 55%", icon: MailOpen },
    { label: "No Response", value: noResponse, accent: "215 15% 55%", icon: PhoneOff },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
      {stats.map((s) => (
        <div
          key={s.label}
          className={cn(
            "panel flex items-center gap-2.5 p-3 transition-colors hover:border-primary/30",
          )}
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
            style={{
              background: `hsl(${s.accent} / 0.12)`,
              color: `hsl(${s.accent})`,
            }}
          >
            <s.icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {s.label}
            </p>
            <p className="text-xl font-semibold tabular leading-tight">
              {s.value.toLocaleString("cs-CZ")}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
