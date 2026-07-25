"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Bell, Moon, Search, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { NAV_ITEMS } from "./nav-config";
import { useUIStore } from "@/store/use-ui-store";
import { useAppStore } from "@/store/use-app-store";
import { cn, initials } from "@/lib/utils";

function useNotifications() {
  const leads = useAppStore((s) => s.leads);
  const tasks = useAppStore((s) => s.tasks);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = tasks.filter(
    (t) => t.status !== "Done" && t.due && t.due < today,
  );
  const followups = leads.filter(
    (l) => l.nextFollowUp && l.nextFollowUp <= today,
  );
  const items = [
    ...followups.slice(0, 4).map((l) => ({
      id: l.id,
      title: `Follow-up: ${l.company}`,
      sub: "Naplánováno na dnes",
      tone: "warning" as const,
    })),
    ...overdue.slice(0, 4).map((t) => ({
      id: t.id,
      title: t.title,
      sub: "Úkol po termínu",
      tone: "destructive" as const,
    })),
  ];
  return items;
}

export function Header() {
  const pathname = usePathname();
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);
  const displayName = useUIStore((s) => s.displayName);
  const role = useUIStore((s) => s.role);
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const notifications = useNotifications();

  const current =
    NAV_ITEMS.find((n) =>
      n.href === "/" ? pathname === "/" : pathname.startsWith(n.href),
    ) ?? NAV_ITEMS[0];

  const dateStr = new Date().toLocaleDateString("cs-CZ", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border bg-background/70 px-5 backdrop-blur-xl">
      <div className="min-w-0">
        <h1 className="truncate text-lg font-semibold leading-tight">
          {current.label}
        </h1>
        <p className="truncate text-xs text-muted-foreground capitalize">
          {dateStr}
        </p>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Search */}
        <button
          onClick={() => setSearchOpen(true)}
          className="group hidden h-9 items-center gap-2 rounded-lg border border-border bg-surface/50 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
        >
          <Search className="h-4 w-4" />
          <span className="pr-8">Hledat…</span>
          <kbd className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px]">
            ⌘K
          </kbd>
        </button>
        <Button
          variant="outline"
          size="icon"
          className="sm:hidden"
          onClick={() => setSearchOpen(true)}
        >
          <Search className="h-4 w-4" />
        </Button>

        {/* Theme */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Přepnout vzhled"
        >
          {mounted && theme === "dark" ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px]" />
          )}
        </Button>

        {/* Notifications */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="h-[18px] w-[18px]" />
              {notifications.length > 0 && (
                <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-semibold text-destructive-foreground">
                  {notifications.length}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
              <p className="text-sm font-semibold">Notifikace</p>
              <Badge variant="secondary">{notifications.length} nových</Badge>
            </div>
            <div className="max-h-80 overflow-y-auto p-1">
              {notifications.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  Všechno hotové 🎉
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-surface-muted"
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                        n.tone === "destructive"
                          ? "bg-destructive"
                          : "bg-warning",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{n.title}</p>
                      <p className="text-xs text-muted-foreground">{n.sub}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-surface-muted">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-primary to-violet-500 text-xs font-semibold text-primary-foreground">
                {initials(displayName)}
              </span>
              <span className="hidden text-left lg:block">
                <span className="block text-sm font-medium leading-tight">
                  {displayName}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {role}
                </span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>{displayName}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Profil</DropdownMenuItem>
            <DropdownMenuItem>Fakturace</DropdownMenuItem>
            <DropdownMenuItem>Předvolby</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive">
              Odhlásit se
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
