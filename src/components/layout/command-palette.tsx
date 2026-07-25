"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CornerDownLeft,
  ListTodo,
  NotebookPen,
  PhoneCall,
  Search,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { NAV_ITEMS } from "./nav-config";
import { useUIStore } from "@/store/use-ui-store";
import { useAppStore } from "@/store/use-app-store";
import { TASK_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Result = {
  id: string;
  label: string;
  sub?: string;
  icon: React.ReactNode;
  href: string;
  group: string;
};

export function CommandPalette() {
  const open = useUIStore((s) => s.searchOpen);
  const setOpen = useUIStore((s) => s.setSearchOpen);
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const leads = useAppStore((s) => s.leads);
  const tasks = useAppStore((s) => s.tasks);
  const notes = useAppStore((s) => s.notes);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  React.useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const results = React.useMemo<Result[]>(() => {
    const term = q.trim().toLowerCase();
    const out: Result[] = [];
    NAV_ITEMS.forEach((n) => {
      if (!term || n.label.toLowerCase().includes(term))
        out.push({
          id: "nav-" + n.href,
          label: n.label,
          sub: n.hint,
          icon: <n.icon className="h-4 w-4" />,
          href: n.href,
          group: "Navigace",
        });
    });
    if (term) {
      leads
        .filter(
          (l) =>
            l.company.toLowerCase().includes(term) ||
            l.email.toLowerCase().includes(term),
        )
        .slice(0, 5)
        .forEach((l) =>
          out.push({
            id: l.id,
            label: l.company,
            sub: l.email || l.website,
            icon: <PhoneCall className="h-4 w-4" />,
            href: `/cold-calling?lead=${l.id}`,
            group: "Leady",
          }),
        );
      tasks
        .filter((t) => t.title.toLowerCase().includes(term))
        .slice(0, 4)
        .forEach((t) =>
          out.push({
            id: t.id,
            label: t.title,
            sub: TASK_STATUS_LABEL[t.status],
            icon: <ListTodo className="h-4 w-4" />,
            href: "/tasks",
            group: "Úkoly",
          }),
        );
      notes
        .filter(
          (n) =>
            n.title.toLowerCase().includes(term) ||
            n.body.toLowerCase().includes(term),
        )
        .slice(0, 4)
        .forEach((n) =>
          out.push({
            id: n.id,
            label: n.title,
            sub: n.folder,
            icon: <NotebookPen className="h-4 w-4" />,
            href: `/notes?note=${n.id}`,
            group: "Poznámky",
          }),
        );
    }
    return out;
  }, [q, leads, tasks, notes]);

  const grouped = React.useMemo(() => {
    const m = new Map<string, Result[]>();
    results.forEach((r) => {
      if (!m.has(r.group)) m.set(r.group, []);
      m.get(r.group)!.push(r);
    });
    return Array.from(m.entries());
  }, [results]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Hledat leady, úkoly, poznámky, stránky…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) go(results[0].href);
            }}
          />
          <kbd className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {grouped.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Žádné výsledky pro „{q}“.
            </p>
          )}
          {grouped.map(([group, items]) => (
            <div key={group} className="mb-2">
              <p className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {group}
              </p>
              {items.map((r) => (
                <button
                  key={r.id}
                  onClick={() => go(r.href)}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-surface-muted",
                  )}
                >
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-surface-muted text-muted-foreground group-hover:text-foreground">
                    {r.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {r.label}
                    </span>
                    {r.sub && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {r.sub}
                      </span>
                    )}
                  </span>
                  <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
