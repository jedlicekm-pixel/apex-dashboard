"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  Database,
  Download,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { useUIStore } from "@/store/use-ui-store";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { initials } from "@/lib/utils";

export default function SettingsPage() {
  const hydrated = useHydrated();
  const { theme, setTheme } = useTheme();
  const ui = useUIStore();
  const app = useAppStore();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [saved, setSaved] = React.useState(false);

  if (!hydrated) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const exportData = () => {
    const data = {
      leads: app.leads,
      tasks: app.tasks,
      habits: app.habits,
      notes: app.notes,
      metrics: app.metrics,
      chat: app.chat,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `apex-os-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      app.replaceAll(data);
    } catch {
      alert("Neplatný soubor zálohy.");
    }
  };

  const flashSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Nastavení"
        description="Spravuj profil, vzhled a lokální data."
      />

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4" /> Profil
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-primary to-violet-500 text-xl font-semibold text-primary-foreground">
              {initials(ui.displayName)}
            </span>
            <div>
              <p className="font-semibold">{ui.displayName}</p>
              <p className="text-sm text-muted-foreground">{ui.role}</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Zobrazované jméno</Label>
              <Input
                value={ui.displayName}
                onChange={(e) => ui.setProfile({ displayName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pozice</Label>
              <Input
                value={ui.role}
                onChange={(e) => ui.setProfile({ role: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>E-mail</Label>
              <Input
                type="email"
                value={ui.email}
                onChange={(e) => ui.setProfile({ email: e.target.value })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Goals */}
      <Card>
        <CardHeader>
          <CardTitle>Týdenní cíle</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Cíl hovorů / týden</Label>
            <Input
              type="number"
              value={ui.weeklyCallTarget}
              onChange={(e) =>
                ui.setProfile({ weeklyCallTarget: Number(e.target.value) })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Cíl schůzek / týden</Label>
            <Input
              type="number"
              value={ui.weeklyMeetingTarget}
              onChange={(e) =>
                ui.setProfile({ weeklyMeetingTarget: Number(e.target.value) })
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Vzhled</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Row
            title="Téma"
            description="Tmavé téma je vyladěné pro dlouhé focus session."
          >
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface/50 p-0.5">
              <button
                onClick={() => setTheme("light")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${theme === "light" ? "bg-surface-elevated" : "text-muted-foreground"}`}
              >
                <Sun className="h-4 w-4" /> Světlé
              </button>
              <button
                onClick={() => setTheme("dark")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${theme === "dark" ? "bg-surface-elevated" : "text-muted-foreground"}`}
              >
                <Moon className="h-4 w-4" /> Tmavé
              </button>
            </div>
          </Row>
          <Separator />
          <Row
            title="Defaultně sbalit postranní panel"
            description="Maximální místo pro tabulku."
          >
            <Switch
              checked={ui.sidebarCollapsed}
              onCheckedChange={(v) => ui.setSidebar(v)}
            />
          </Row>
        </CardContent>
      </Card>

      {/* Data */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4" /> Data a úložiště
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Apex OS je offline-first. Všechna data žijí v lokálním úložišti
            prohlížeče — {app.leads.length} leadů, {app.tasks.length} úkolů,{" "}
            {app.notes.length} poznámek.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportData}>
              <Download className="h-4 w-4" /> Export zálohy (JSON)
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" /> Import zálohy
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (confirm("Obnovit všechna data na demo dataset?")) {
                  app.resetAll();
                  flashSaved();
                }
              }}
            >
              <RotateCcw className="h-4 w-4" /> Obnovit demo
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => {
                if (confirm("Trvale smazat všechny leady, úkoly, návyky a poznámky?"))
                  app.clearAll();
              }}
            >
              <Trash2 className="h-4 w-4" /> Smazat vše
            </Button>
          </div>
          {saved && (
            <p className="text-sm text-success">Hotovo — data aktualizována.</p>
          )}
        </CardContent>
      </Card>

      <p className="pb-4 text-center text-xs text-muted-foreground">
        Apex OS · postaveno na Next.js, TanStack Table, Recharts a Zustand
      </p>
    </div>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}
