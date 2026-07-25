"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { HourWeekdayHeatmap } from "@/components/performance/perf-heatmap";
import {
  avg,
  habitScoreForDate,
  lastNDays,
  sum,
} from "@/lib/analytics";
import { formatDate, formatNumber } from "@/lib/utils";

const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

const fmtDay = (d: string) =>
  new Date(d).toLocaleDateString("cs-CZ", { day: "numeric", month: "short" });

export default function PerformancePage() {
  const hydrated = useHydrated();
  const metrics = useAppStore((s) => s.metrics);
  const habits = useAppStore((s) => s.habits);
  const [range, setRange] = React.useState("30");

  if (!hydrated) return <PerfSkeleton />;

  const days = Number(range);
  const data = lastNDays(metrics, days).map((m) => ({
    ...m,
    habitScore: habitScoreForDate(habits, m.date),
    productivity: Math.min(
      100,
      Math.round(m.calls * 0.6 + m.meetings * 6 + m.tasksCompleted * 3 + m.focusHours * 4),
    ),
  }));

  const totalCalls = sum(data.map((d) => d.calls));
  const totalMeetings = sum(data.map((d) => d.meetings));
  const avgProd = Math.round(avg(data.map((d) => d.productivity)));
  const best = [...data].sort((a, b) => b.productivity - a.productivity)[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Výkon"
        description="Tvé osobní analytické centrum — měř to, co se násobí."
        actions={
          <Tabs value={range} onValueChange={setRange}>
            <TabsList>
              <TabsTrigger value="30">30 dní</TabsTrigger>
              <TabsTrigger value="90">90 dní</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Celkem hovorů" value={formatNumber(totalCalls)} accent="245 80% 66%" />
        <Stat label="Domluvené schůzky" value={formatNumber(totalMeetings)} accent="152 58% 48%" />
        <Stat label="Průměrná produktivita" value={`${avgProd}`} accent="38 95% 58%" />
        <Stat label="Nejlepší den" value={best ? formatDate(best.date) : "—"} accent="280 70% 68%" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Hovory denně">
          <AreaChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <defs>
              <linearGradient id="pc" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(245 80% 66%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(245 80% 66%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={30} {...axisProps} />
            <YAxis width={30} {...axisProps} />
            <Tooltip content={<ChartTooltip unit=" hovorů" />} />
            <Area type="monotone" name="Hovory" dataKey="calls" stroke="hsl(245 80% 66%)" strokeWidth={2} fill="url(#pc)" />
          </AreaChart>
        </ChartCard>

        <ChartCard title="Schůzky denně">
          <BarChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={30} {...axisProps} />
            <YAxis width={28} {...axisProps} />
            <Tooltip content={<ChartTooltip unit=" schůzek" />} cursor={{ fill: "hsl(var(--surface-muted))" }} />
            <Bar dataKey="meetings" name="Schůzky" fill="hsl(152 58% 48%)" radius={[3, 3, 0, 0]} maxBarSize={12} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Hotové úkoly">
          <BarChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={30} {...axisProps} />
            <YAxis width={28} {...axisProps} />
            <Tooltip content={<ChartTooltip unit=" úkolů" />} cursor={{ fill: "hsl(var(--surface-muted))" }} />
            <Bar dataKey="tasksCompleted" name="Úkoly" fill="hsl(38 95% 58%)" radius={[3, 3, 0, 0]} maxBarSize={12} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Splněné návyky">
          <AreaChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <defs>
              <linearGradient id="ph" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(280 70% 68%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(280 70% 68%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={30} {...axisProps} />
            <YAxis width={32} domain={[0, 100]} unit="%" {...axisProps} />
            <Tooltip content={<ChartTooltip unit="%" />} />
            <Area type="monotone" name="Skóre návyků" dataKey="habitScore" stroke="hsl(280 70% 68%)" strokeWidth={2} fill="url(#ph)" />
          </AreaChart>
        </ChartCard>
      </div>

      <ChartCard title="Skóre produktivity" tall>
        <LineChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={30} {...axisProps} />
          <YAxis width={30} {...axisProps} />
          <Tooltip content={<ChartTooltip />} />
          <Line type="monotone" name="Produktivita" dataKey="productivity" stroke="hsl(190 80% 55%)" strokeWidth={2.25} dot={false} />
        </LineChart>
      </ChartCard>

      {/* Heatmaps */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Výkon dle hodiny × dne v týdnu</CardTitle>
          </CardHeader>
          <CardContent>
            <HourWeekdayHeatmap metrics={metrics} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Výkon dle dne v týdnu</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px] pl-0">
            <WeekdayBars metrics={metrics} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function WeekdayBars({ metrics }: { metrics: any[] }) {
  // index by JS weekday 0=Sun..6=Sat; display Mon-first.
  const buckets = Array.from({ length: 7 }, () => ({ calls: 0, n: 0 }));
  lastNDays(metrics, 84).forEach((m) => {
    const dow = new Date(m.date).getDay();
    buckets[dow].calls += m.calls;
    buckets[dow].n++;
  });
  const labels = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const data = order.map((i, idx) => ({
    day: labels[idx],
    calls: buckets[i].n ? Math.round(buckets[i].calls / buckets[i].n) : 0,
  }));
  const max = Math.max(...data.map((d) => d.calls), 1);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="day" {...axisProps} />
        <YAxis width={30} {...axisProps} />
        <Tooltip content={<ChartTooltip labelIsDate={false} unit=" prům. hovorů" />} cursor={{ fill: "hsl(var(--surface-muted))" }} />
        <Bar dataKey="calls" name="Prům. hovory" radius={[4, 4, 0, 0]} maxBarSize={42}>
          {data.map((d, i) => (
            <Cell key={i} fill={`hsl(245 80% 66% / ${0.35 + (d.calls / max) * 0.65})`} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartCard({
  title,
  children,
  tall,
}: {
  title: string;
  children: React.ReactElement;
  tall?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className={tall ? "h-[300px] pl-0" : "h-[230px] pl-0"}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular" style={{ color: `hsl(${accent})` }}>
        {value}
      </p>
    </Card>
  );
}

function PerfSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-44" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-64" />
        ))}
      </div>
    </div>
  );
}
