"use client";

import * as React from "react";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Plus,
  Timer,
  Trash2,
} from "lucide-react";
import { Task, Priority, TaskStatus } from "@/types";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITIES, PRIORITY_STYLE } from "@/lib/lead-meta";
import { PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/labels";
import { cn, formatDate, relativeDate, todayISO } from "@/lib/utils";

export default function TasksPage() {
  const hydrated = useHydrated();
  const tasks = useAppStore((s) => s.tasks);
  const addTask = useAppStore((s) => s.addTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);

  const [title, setTitle] = React.useState("");
  const [priority, setPriority] = React.useState<Priority>("Medium");
  const [due, setDue] = React.useState(todayISO());
  const [estimate, setEstimate] = React.useState(30);

  if (!hydrated) return <TasksSkeleton />;

  const open = tasks.filter((t) => t.status !== "Done");
  const today = open.filter((t) => !t.due || t.due <= todayISO());
  const upcoming = open.filter((t) => t.due && t.due > todayISO());
  const done = tasks.filter((t) => t.status === "Done");

  const minsToday = today.reduce((a, t) => a + t.estimateMins, 0);

  const submit = () => {
    if (!title.trim()) return;
    addTask({ title: title.trim(), priority, due, estimateMins: estimate });
    setTitle("");
    setEstimate(30);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Úkoly"
        description="Naplánuj si den s rozmyslem. Nejdřív věci s největším dopadem."
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={CalendarDays} label="Termín dnes" value={`${today.length}`} accent="245 80% 66%" />
        <StatCard icon={Timer} label="Plánovaný čas" value={`${Math.round((minsToday / 60) * 10) / 10}h`} accent="190 80% 55%" />
        <StatCard icon={Flame} label="Otevřené úkoly" value={`${open.length}`} accent="38 95% 58%" />
        <StatCard icon={CheckCircle2} label="Hotové" value={`${done.length}`} accent="152 58% 48%" />
      </div>

      {/* Composer */}
      <Card className="p-4">
        <div className="mb-2 flex items-center gap-2">
          <Plus className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold">Přidat úkol</p>
          <span className="ml-auto text-[11px] text-muted-foreground">
            nebo ⌘ . pro agenta
          </span>
        </div>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="Napiš text úkolu a stiskni Enter…"
            className="flex-1"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
              <SelectTrigger className="w-28">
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
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="h-9 rounded-lg border border-input bg-surface/50 px-2 text-sm outline-none [color-scheme:dark]"
            />
            <div className="flex items-center gap-1 rounded-lg border border-input bg-surface/50 px-2">
              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="number"
                min={5}
                step={5}
                value={estimate}
                onChange={(e) => setEstimate(Number(e.target.value))}
                className="h-9 w-12 bg-transparent text-sm outline-none"
              />
              <span className="text-xs text-muted-foreground">min</span>
            </div>
            <Button
              onClick={submit}
              disabled={!title.trim()}
              title={!title.trim() ? "Nejdřív napiš text úkolu" : "Přidat úkol"}
            >
              <Plus className="h-4 w-4" /> Přidat
            </Button>
          </div>
        </div>
      </Card>

      {/* Lists */}
      <Tabs defaultValue="today">
        <TabsList>
          <TabsTrigger value="today">
            Dnes <Badge variant="secondary">{today.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="upcoming">
            Nadcházející <Badge variant="secondary">{upcoming.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="completed">
            Hotové <Badge variant="secondary">{done.length}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="today">
          <TaskList
            tasks={today}
            {...{ toggleTask, updateTask, deleteTask }}
            emptyText="Dnes nemáš nic. Přidej úkol nebo si vezmi něco z nadcházejících."
          />
        </TabsContent>
        <TabsContent value="upcoming">
          <TaskList
            tasks={upcoming}
            {...{ toggleTask, updateTask, deleteTask }}
            emptyText="Žádné nadcházející úkoly."
          />
        </TabsContent>
        <TabsContent value="completed">
          <TaskList
            tasks={done}
            {...{ toggleTask, updateTask, deleteTask }}
            emptyText="Zatím žádné hotové úkoly."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TaskList({
  tasks,
  toggleTask,
  updateTask,
  deleteTask,
  emptyText,
}: {
  tasks: Task[];
  toggleTask: (id: string) => void;
  updateTask: (id: string, p: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  emptyText: string;
}) {
  const ordered = [...tasks].sort(
    (a, b) =>
      PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) ||
      (a.due ?? "").localeCompare(b.due ?? ""),
  );
  if (!tasks.length)
    return (
      <Card className="flex h-40 items-center justify-center text-sm text-muted-foreground">
        {emptyText}
      </Card>
    );
  return (
    <div className="space-y-2">
      {ordered.map((t) => {
        const done = t.status === "Done";
        const overdue = !done && t.due && t.due < todayISO();
        const pr = PRIORITY_STYLE[t.priority];
        return (
          <Card
            key={t.id}
            className={cn(
              "group flex items-center gap-3 p-3 transition-colors hover:border-primary/30",
              done && "opacity-60",
            )}
          >
            <button onClick={() => toggleTask(t.id)} className="shrink-0">
              {done ? (
                <CheckCircle2 className="h-5 w-5 text-success" />
              ) : (
                <Circle className="h-5 w-5 text-muted-foreground transition-colors hover:text-primary" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-sm font-medium", done && "line-through")}>
                {t.title}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className={cn("inline-flex items-center gap-1 font-medium", pr.text)}>
                  <span className="flex items-end gap-0.5">
                    {[1, 2, 3, 4].map((b) => (
                      <span key={b} className={cn("w-0.5 rounded-full", b <= pr.bars ? "bg-current" : "bg-current/20")} style={{ height: 4 + b * 2 }} />
                    ))}
                  </span>
                  {PRIORITY_LABEL[t.priority]}
                </span>
                {t.due && (
                  <span className={cn(overdue && "text-destructive")}>
                    <CalendarDays className="mr-1 inline h-3 w-3" />
                    {done ? formatDate(t.completedAt) : relativeDate(t.due)}
                  </span>
                )}
                <span>
                  <Clock className="mr-1 inline h-3 w-3" />
                  {t.estimateMins} min
                </span>
              </div>
            </div>
            {!done && (
              <Select
                value={t.status}
                onValueChange={(v) => updateTask(t.id, { status: v as TaskStatus })}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todo">{TASK_STATUS_LABEL.Todo}</SelectItem>
                  <SelectItem value="In Progress">{TASK_STATUS_LABEL["In Progress"]}</SelectItem>
                  <SelectItem value="Done">{TASK_STATUS_LABEL.Done}</SelectItem>
                </SelectContent>
              </Select>
            )}
            <button
              onClick={() => deleteTask(t.id)}
              className="shrink-0 rounded p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </Card>
        );
      })}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: any;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span
        className="grid h-10 w-10 place-items-center rounded-lg"
        style={{ background: `hsl(${accent} / 0.12)`, color: `hsl(${accent})` }}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-xl font-semibold tabular">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </Card>
  );
}

function TasksSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-40" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[72px]" />
        ))}
      </div>
      <Skeleton className="h-14" />
      <Skeleton className="h-64" />
    </div>
  );
}
