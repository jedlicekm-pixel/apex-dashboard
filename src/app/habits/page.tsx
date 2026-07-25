"use client";

import * as React from "react";
import { Check, Flame, Plus, Trash2, TrendingUp } from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { YearHeatmap } from "@/components/habits/year-heatmap";
import {
  currentStreak,
  habitCompletionPct,
  habitScoreForDate,
  longestStreak,
} from "@/lib/analytics";
import { cn, isoDaysAgo, todayISO } from "@/lib/utils";

export default function HabitsPage() {
  const hydrated = useHydrated();
  const habits = useAppStore((s) => s.habits);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const addHabit = useAppStore((s) => s.addHabit);
  const deleteHabit = useAppStore((s) => s.deleteHabit);
  const [newName, setNewName] = React.useState("");

  if (!hydrated) return <HabitsSkeleton />;

  const todayScore = habitScoreForDate(habits, todayISO());
  const bestStreak = Math.max(0, ...habits.map((h) => currentStreak(h)));
  const last7Dates = Array.from({ length: 7 }, (_, i) => isoDaysAgo(6 - i));

  const overallLevel = (iso: string) => {
    if (!habits.length) return 0;
    const done = habits.filter((h) => h.log[iso]).length;
    const pct = done / habits.length;
    if (pct === 0) return 0;
    return Math.ceil(pct * 4);
  };

  const palette = ["245 80% 66%", "152 58% 48%", "38 95% 58%", "280 70% 68%", "190 80% 55%"];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Návyky"
        description="Drobné disciplíny, denně skládané. Klepnutím na den jej přepneš."
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newName.trim()) {
                  addHabit({
                    name: newName.trim(),
                    color: palette[habits.length % palette.length],
                  });
                  setNewName("");
                }
              }}
              placeholder="Nový návyk…"
              className="w-44"
            />
            <Button
              onClick={() => {
                if (!newName.trim()) return;
                addHabit({
                  name: newName.trim(),
                  color: palette[habits.length % palette.length],
                });
                setNewName("");
              }}
            >
              <Plus className="h-4 w-4" /> Přidat
            </Button>
          </div>
        }
      />

      {/* Top stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Dnešní skóre
              </p>
              <p className="mt-1 text-3xl font-semibold tabular">{todayScore}%</p>
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-primary/12 text-primary">
              <TrendingUp className="h-6 w-6" />
            </span>
          </div>
          <Progress value={todayScore} className="mt-4" />
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-500/12 text-amber-400">
            <Flame className="h-6 w-6" />
          </span>
          <div>
            <p className="text-3xl font-semibold tabular">{bestStreak}</p>
            <p className="text-xs text-muted-foreground">Nejdelší aktivní streak (dny)</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-500/12 text-emerald-400">
            <Check className="h-6 w-6" />
          </span>
          <div>
            <p className="text-3xl font-semibold tabular">{habits.length}</p>
            <p className="text-xs text-muted-foreground">Sledované návyky</p>
          </div>
        </Card>
      </div>

      {/* Overall yearly heatmap */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Konzistence · posledních 12 měsíců</CardTitle>
        </CardHeader>
        <CardContent>
          <YearHeatmap getLevel={overallLevel} />
          <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
            Méně
            {[0, 1, 2, 3, 4].map((l) => (
              <span
                key={l}
                className={cn("h-[10px] w-[10px] rounded-[2px]", l === 0 && "bg-surface-muted")}
                style={l > 0 ? { backgroundColor: `hsl(245 80% 66% / ${[0, 0.35, 0.55, 0.78, 1][l]})` } : undefined}
              />
            ))}
            Více
          </div>
        </CardContent>
      </Card>

      {habits.length === 0 && (
        <Card className="flex h-40 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <p>Zatím nemáš žádné návyky.</p>
          <p>Přidej první nahoře vpravo.</p>
        </Card>
      )}

      {/* Per-habit */}
      <div className="grid gap-4 lg:grid-cols-2">
        {habits.map((h) => {
          const streak = currentStreak(h);
          const pct = habitCompletionPct(h, 30);
          const best = longestStreak(h);
          return (
            <Card key={h.id} className="group p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-10 w-10 place-items-center rounded-xl text-lg"
                    style={{ background: `hsl(${h.color} / 0.15)` }}
                  >
                    {h.emoji}
                  </span>
                  <div>
                    <p className="font-semibold">{h.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Cíl {h.cadenceTarget}×/týdně · rekord {best} dní
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge style={{ color: `hsl(${h.color})`, background: `hsl(${h.color} / 0.12)` }} className="border-transparent">
                    <Flame className="h-3 w-3" /> {streak}d
                  </Badge>
                  <button
                    onClick={() => deleteHabit(h.id)}
                    className="rounded p-1 text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* last 7 days */}
              <div className="mt-4 flex items-center justify-between gap-1">
                {last7Dates.map((d) => {
                  const done = !!h.log[d];
                  const label = new Date(d).toLocaleDateString("cs-CZ", { weekday: "narrow" });
                  return (
                    <button
                      key={d}
                      onClick={() => toggleHabit(h.id, d)}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <span className="text-[10px] text-muted-foreground capitalize">{label}</span>
                      <span
                        className={cn(
                          "grid h-8 w-full max-w-10 place-items-center rounded-lg border transition-all",
                          done
                            ? "border-transparent text-white"
                            : "border-border text-transparent hover:border-primary/40",
                        )}
                        style={done ? { background: `hsl(${h.color})` } : undefined}
                      >
                        <Check className="h-4 w-4" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Splněno za 30 dní</span>
                  <span className="tabular font-medium text-foreground">{pct}%</span>
                </div>
                <Progress value={pct} />
              </div>

              <div className="mt-4">
                <YearHeatmap
                  weeks={30}
                  colorVar={h.color}
                  getLevel={(iso) => (h.log[iso] ? 4 : 0)}
                  onToggle={(iso) => toggleHabit(h.id, iso)}
                />
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function HabitsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-40" />
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-44" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    </div>
  );
}
