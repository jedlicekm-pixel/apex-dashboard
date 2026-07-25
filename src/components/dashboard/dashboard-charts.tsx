"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DayMetric, Habit } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { habitScoreForDate, lastNDays } from "@/lib/analytics";

const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

function fmtDay(d: string) {
  return new Date(d).toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "short",
  });
}

export function CallsChart({ metrics }: { metrics: DayMetric[] }) {
  const data = lastNDays(metrics, 30);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Hovory · posledních 30 dní</CardTitle>
      </CardHeader>
      <CardContent className="h-[240px] pl-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <defs>
              <linearGradient id="calls" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(245 80% 66%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(245 80% 66%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="hsl(var(--border))"
            />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={28} {...axisProps} />
            <YAxis width={32} {...axisProps} />
            <Tooltip content={<ChartTooltip unit=" hovorů" />} cursor={{ stroke: "hsl(var(--border))" }} />
            <Area
              type="monotone"
              name="Hovory"
              dataKey="calls"
              stroke="hsl(245 80% 66%)"
              strokeWidth={2}
              fill="url(#calls)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function MeetingsChart({ metrics }: { metrics: DayMetric[] }) {
  const data = lastNDays(metrics, 30);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Schůzky · posledních 30 dní</CardTitle>
      </CardHeader>
      <CardContent className="h-[240px] pl-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={28} {...axisProps} />
            <YAxis width={28} {...axisProps} />
            <Tooltip content={<ChartTooltip unit=" schůzek" />} cursor={{ fill: "hsl(var(--surface-muted))" }} />
            <Bar dataKey="meetings" name="Schůzky" fill="hsl(152 58% 48%)" radius={[3, 3, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function ProductivityTrend({ metrics }: { metrics: DayMetric[] }) {
  const data = lastNDays(metrics, 30).map((m) => ({
    date: m.date,
    score: Math.min(
      100,
      Math.round(m.calls * 0.6 + m.meetings * 6 + m.tasksCompleted * 3 + m.focusHours * 4),
    ),
    focus: m.focusHours,
  }));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Trend produktivity</CardTitle>
      </CardHeader>
      <CardContent className="h-[240px] pl-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={28} {...axisProps} />
            <YAxis width={30} {...axisProps} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: "hsl(var(--border))" }} />
            <Line type="monotone" name="Skóre" dataKey="score" stroke="hsl(38 95% 58%)" strokeWidth={2} dot={false} />
            <Line type="monotone" name="Hodiny soustředění" dataKey="focus" stroke="hsl(190 80% 55%)" strokeWidth={1.75} strokeDasharray="4 3" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function HabitConsistency({
  metrics,
  habits,
}: {
  metrics: DayMetric[];
  habits: Habit[];
}) {
  const data = lastNDays(metrics, 30).map((m) => ({
    date: m.date,
    score: habitScoreForDate(habits, m.date),
  }));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Konzistence návyků</CardTitle>
      </CardHeader>
      <CardContent className="h-[240px] pl-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <defs>
              <linearGradient id="habit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(280 70% 68%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(280 70% 68%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={28} {...axisProps} />
            <YAxis width={32} domain={[0, 100]} unit="%" {...axisProps} />
            <Tooltip content={<ChartTooltip unit="%" />} cursor={{ stroke: "hsl(var(--border))" }} />
            <Area type="monotone" name="Skóre návyků" dataKey="score" stroke="hsl(280 70% 68%)" strokeWidth={2} fill="url(#habit)" />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

export function WeeklyPerformance({ metrics }: { metrics: DayMetric[] }) {
  // index by JS weekday (0=Sun..6=Sat); we'll display Mon-first.
  const buckets = Array.from({ length: 7 }, () => ({ calls: 0, meetings: 0, n: 0 }));
  lastNDays(metrics, 56).forEach((m) => {
    const dow = new Date(m.date).getDay();
    buckets[dow].calls += m.calls;
    buckets[dow].meetings += m.meetings;
    buckets[dow].n += 1;
  });
  const labels = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const data = order.map((i, idx) => ({
    day: labels[idx],
    calls: buckets[i].n ? Math.round(buckets[i].calls / buckets[i].n) : 0,
    meetings: buckets[i].n ? Math.round((buckets[i].meetings / buckets[i].n) * 10) / 10 : 0,
  }));

  return (
    <Card className="xl:col-span-2">
      <CardHeader className="pb-2">
        <CardTitle>Týdenní výkon · průměr podle dne</CardTitle>
      </CardHeader>
      <CardContent className="h-[260px] pl-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="day" {...axisProps} />
            <YAxis width={30} {...axisProps} />
            <Tooltip content={<ChartTooltip labelIsDate={false} />} cursor={{ fill: "hsl(var(--surface-muted))" }} />
            <Bar dataKey="calls" name="Prům. hovory" fill="hsl(245 80% 66%)" radius={[4, 4, 0, 0]} maxBarSize={34} />
            <Bar dataKey="meetings" name="Prům. schůzky" fill="hsl(152 58% 48%)" radius={[4, 4, 0, 0]} maxBarSize={34} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
