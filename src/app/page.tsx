"use client";

import {
  CalendarClock,
  CheckCircle2,
  Flame,
  Mail,
  PhoneCall,
  Target,
  Timer,
  Users,
} from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  computeKpis,
  habitScoreForDate,
  lastNDays,
} from "@/lib/analytics";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { AiSummary } from "@/components/dashboard/ai-summary";
import {
  CallsChart,
  HabitConsistency,
  MeetingsChart,
  ProductivityTrend,
  WeeklyPerformance,
} from "@/components/dashboard/dashboard-charts";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/utils";

export default function DashboardPage() {
  const hydrated = useHydrated();
  const leads = useAppStore((s) => s.leads);
  const tasks = useAppStore((s) => s.tasks);
  const habits = useAppStore((s) => s.habits);
  const metrics = useAppStore((s) => s.metrics);
  const notes = useAppStore((s) => s.notes);

  if (!hydrated) return <DashboardSkeleton />;

  const kpis = computeKpis(metrics, leads, tasks, habits);
  const last14 = lastNDays(metrics, 14);
  const callsSpark = last14.map((m) => m.calls);
  const meetingsSpark = last14.map((m) => m.meetings);
  const emailsSpark = last14.map((m) => m.emails);
  const focusSpark = last14.map((m) => m.focusHours);
  const tasksSpark = last14.map((m) => m.tasksCompleted);
  const habitSpark = last14.map((m) => habitScoreForDate(habits, m.date));

  const delta = (arr: number[]) => {
    if (arr.length < 8) return 0;
    const recent = arr.slice(-7).reduce((a, b) => a + b, 0);
    const prev = arr.slice(0, 7).reduce((a, b) => a + b, 0) || 1;
    return Math.round(((recent - prev) / prev) * 100);
  };

  return (
    <div className="space-y-6">
      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Hovory dnes"
          value={formatNumber(kpis.callsToday)}
          delta={delta(callsSpark)}
          icon={PhoneCall}
          spark={callsSpark}
          accent="245 80% 66%"
        />
        <KpiCard
          label="Domluvené schůzky"
          value={formatNumber(kpis.meetingsBooked)}
          delta={delta(meetingsSpark)}
          icon={CalendarClock}
          spark={meetingsSpark}
          accent="152 58% 48%"
        />
        <KpiCard
          label="Konverze"
          value={kpis.conversionRate.toFixed(1)}
          suffix="%"
          icon={Target}
          spark={meetingsSpark}
          accent="38 95% 58%"
        />
        <KpiCard
          label="Odeslané e-maily"
          value={formatNumber(kpis.emailsSent)}
          delta={delta(emailsSpark)}
          icon={Mail}
          spark={emailsSpark}
          accent="190 80% 55%"
        />
        <KpiCard
          label="Hotové úkoly"
          value={formatNumber(kpis.tasksCompleted)}
          delta={delta(tasksSpark)}
          icon={CheckCircle2}
          spark={tasksSpark}
          accent="152 58% 48%"
        />
        <KpiCard
          label="Skóre návyků"
          value={formatNumber(kpis.habitScore)}
          suffix="%"
          delta={delta(habitSpark)}
          icon={Flame}
          spark={habitSpark}
          accent="280 70% 68%"
        />
        <KpiCard
          label="Hodiny soustředění"
          value={kpis.focusHours.toFixed(1)}
          suffix="h"
          delta={delta(focusSpark)}
          icon={Timer}
          spark={focusSpark}
          accent="190 80% 55%"
        />
        <KpiCard
          label="Aktivní leady"
          value={formatNumber(kpis.activeLeads)}
          icon={Users}
          spark={callsSpark}
          accent="245 80% 66%"
        />
      </div>

      {/* AI summary + first charts */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-1">
          <AiSummary snapshot={{ leads, tasks, habits, notes, metrics }} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:col-span-2">
          <CallsChart metrics={metrics} />
          <MeetingsChart metrics={metrics} />
        </div>
      </div>

      {/* Analytics row */}
      <div className="grid gap-4 xl:grid-cols-2">
        <ProductivityTrend metrics={metrics} />
        <HabitConsistency metrics={metrics} habits={habits} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <WeeklyPerformance metrics={metrics} />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-[116px]" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-[320px]" />
        <Skeleton className="h-[320px] xl:col-span-2" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-[300px]" />
        <Skeleton className="h-[300px]" />
      </div>
    </div>
  );
}
