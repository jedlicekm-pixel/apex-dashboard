import { DayMetric, Habit, Lead, Task } from "@/types";
import { isoDaysAgo, todayISO } from "@/lib/utils";

export function sum(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0);
}

export function avg(arr: number[]) {
  return arr.length ? sum(arr) / arr.length : 0;
}

export function lastNDays(metrics: DayMetric[], n: number) {
  return metrics.slice(-n);
}

export function todayMetric(metrics: DayMetric[]): DayMetric | undefined {
  const t = todayISO();
  return metrics.find((m) => m.date === t) ?? metrics[metrics.length - 1];
}

/** % of habits completed today across all habits. */
export function habitScoreForDate(habits: Habit[], date: string) {
  if (!habits.length) return 0;
  const done = habits.filter((h) => h.log[date]).length;
  return Math.round((done / habits.length) * 100);
}

export function currentStreak(habit: Habit) {
  let streak = 0;
  for (let d = 0; d < 400; d++) {
    const day = isoDaysAgo(d);
    if (habit.log[day]) streak++;
    else if (d === 0) continue; // today not done yet shouldn't break streak
    else break;
  }
  return streak;
}

export function longestStreak(habit: Habit) {
  const days = Object.keys(habit.log)
    .filter((k) => habit.log[k])
    .sort();
  let best = 0;
  let cur = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = new Date(d).getTime();
    if (prev !== null && t - prev === 86400000) cur++;
    else cur = 1;
    best = Math.max(best, cur);
    prev = t;
  }
  return best;
}

export function habitCompletionPct(habit: Habit, windowDays = 30) {
  let done = 0;
  for (let d = 0; d < windowDays; d++) {
    if (habit.log[isoDaysAgo(d)]) done++;
  }
  return Math.round((done / windowDays) * 100);
}

export interface Kpis {
  callsToday: number;
  meetingsBooked: number;
  conversionRate: number;
  emailsSent: number;
  tasksCompleted: number;
  habitScore: number;
  focusHours: number;
  activeLeads: number;
}

export function computeKpis(
  metrics: DayMetric[],
  leads: Lead[],
  tasks: Task[],
  habits: Habit[],
): Kpis {
  const today = todayMetric(metrics);
  const last30 = lastNDays(metrics, 30);
  const calls30 = sum(last30.map((m) => m.calls));
  const meetings30 = sum(last30.map((m) => m.meetings));
  const conversion = calls30 > 0 ? (meetings30 / calls30) * 100 : 0;
  const activeLeads = leads.filter(
    (l) => l.status !== "Won" && l.status !== "Lost",
  ).length;
  const tasksDoneToday = tasks.filter(
    (t) => t.status === "Done" && t.completedAt?.slice(0, 10) === todayISO(),
  ).length;

  return {
    callsToday: today?.calls ?? 0,
    meetingsBooked: meetings30,
    conversionRate: conversion,
    emailsSent: today?.emails ?? 0,
    tasksCompleted: tasksDoneToday || (today?.tasksCompleted ?? 0),
    habitScore: habitScoreForDate(habits, todayISO()),
    focusHours: today?.focusHours ?? 0,
    activeLeads,
  };
}

/*
 * Removed with the personal-analytics `/performance` page:
 *
 *   performanceHeatmap()  Its only consumer was `components/performance/
 *                         perf-heatmap.tsx`. It did not measure anything — it
 *                         SYNTHESISED an hour × weekday matrix by spreading a
 *                         daily call count over a hard-coded bell curve, so the
 *                         "best calling hours" it drew were an artefact of the
 *                         formula, not of any data.
 *
 *   statusBreakdown()     Had no consumer anywhere in the repository.
 */
