import * as React from "react";
import {
  Building2,
  CalendarCheck,
  Handshake,
  Inbox,
  Info,
  MailCheck,
  PlugZap,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardSnapshot } from "@/server/dashboard/contract";
import { PREVIEW_MODE_ENV } from "@/server/dashboard/preview-mode";
import { MetricCard } from "./metric-card";

/** The seven headline metrics, rendered with no value at all. */
const EMPTY_METRICS = [
  { label: "Obchodní účty", icon: Building2, hint: "Unikátní firemní účty." },
  { label: "Dostupné leady", icon: Target, hint: "Validní neoslovené brandové leady." },
  { label: "Osloveno", icon: MailCheck, hint: "Leady s odeslaným prvním e-mailem." },
  { label: "Odpovědi", icon: Inbox, hint: "Skutečné lidské odpovědi." },
  { label: "Projevený zájem", icon: Sparkles, hint: "Odpovědi s reálným obchodním zájmem." },
  { label: "Domluvené schůzky", icon: CalendarCheck, hint: "Potvrzené termíny schůzek." },
  { label: "Získaní klienti", icon: Handshake, hint: "Potvrzená placená spolupráce." },
] as const;

/**
 * Empty state for `unavailable` and `error`.
 *
 * The important part is what it does NOT do: it shows no numbers. Not preview
 * data, not benchmark figures, and not zeros. Every metric renders as a dash,
 * because "we have no data" and "the value is zero" are different claims.
 */
export function UnavailableState({ snapshot }: { snapshot: DashboardSnapshot }) {
  const isError = snapshot.source.mode === "error";
  const Icon = isError ? TriangleAlert : PlugZap;

  return (
    <div className="space-y-6">
      <Card className={isError ? "border-destructive/40" : undefined}>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={
                isError
                  ? "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive"
                  : "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted-foreground"
              }
            >
              <Icon className="h-4.5 w-4.5" aria-hidden />
            </span>
            <CardTitle>
              {isError ? "Datový zdroj selhal" : "Zdroj dat zatím není připojený"}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {snapshot.source.message}
          </p>

          <ul className="max-w-3xl space-y-2 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>
                Živé metriky nejsou dostupné, protože napojení na Google Sheets
                ještě neproběhlo. Dashboard proto vědomě nezobrazuje žádná čísla.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>
                Chybějící údaje se nenahrazují nulou ani ukázkovými daty. Prázdná
                hodnota se zobrazuje jako pomlčka.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>
                Ukázková data lze zapnout výhradně ručně v lokálním vývojovém
                prostředí pomocí{" "}
                <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                  {PREVIEW_MODE_ENV}=true
                </code>
                . Nikdy se nezapnou samy a nikdy nenahradí chybějící produkční
                data.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>
                Není to chyba na tvé straně. Napojení reálných dat je samostatná
                fáze, která vyžaduje vlastní schválení a audit oprávnění.
              </span>
            </li>
          </ul>

          <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted/40 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Postup pro lokální spuštění a zapnutí ukázkových dat je v{" "}
              <span className="font-mono text-foreground">docs/HOW-TO-RUN-DASHBOARD.md</span>.
              Plán napojení živých dat je v{" "}
              <span className="font-mono text-foreground">docs/PHASE-2-LIVE-DATA-PLAN.md</span>.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Metric shell with no values — proves nothing is being invented. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        {EMPTY_METRICS.map((metric) => (
          <MetricCard
            key={metric.label}
            label={metric.label}
            value={null}
            hint={metric.hint}
            icon={metric.icon}
            accent="222 12% 58%"
            contextLabel="data nejsou dostupná"
          />
        ))}
      </div>
    </div>
  );
}
