"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { CommandPalette } from "./command-palette";
import { NAV_ITEMS } from "./nav-config";
import { CommandAgent, CommandAgentFab } from "@/components/command-agent";
import { LegacyLeadSyncers } from "@/components/legacy/legacy-lead-syncers";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-screen w-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8">
          <div className="mx-auto w-full max-w-[1500px] animate-fade-in">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface/90 px-2 py-1.5 backdrop-blur-xl md:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 text-[10px]",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label.split(" ")[0]}
            </Link>
          );
        })}
      </nav>

      <CommandPalette />
      <CommandAgent />
      <CommandAgentFab />
      {/*
        Legacy lead-data syncers are mounted only on the routes whose data they
        maintain — see legacy-lead-syncers.tsx. They used to run on every page,
        which parked sync toasts over the company dashboard and re-ran heavy
        lead matching on a route that does not use that data at all.
      */}
      <LegacyLeadSyncers />
    </div>
  );
}
