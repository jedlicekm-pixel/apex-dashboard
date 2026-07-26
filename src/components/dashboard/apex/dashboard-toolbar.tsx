import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Database, FlaskConical, PlugZap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn, formatDate } from "@/lib/utils";
import { shouldShowPreviewBadge, type DashboardSnapshot } from "@/server/dashboard/contract";
import { num } from "./format";

/**
 * Header: title, period switcher, brand filter, source status, the preview
 * badge and the latest import run.
 *
 * Filters are plain links that change the URL, so filtering is computed on the
 * server by the snapshot service. That keeps a single implementation of every
 * business definition and means the controls are genuinely functional rather
 * than decorative.
 */

/**
 * Filters are links, so they are computed on the server. `basePath` keeps the
 * same toolbar usable from both `/` and `/performance` without either page
 * re-implementing the query-string rule.
 */
function buildHref(params: {
  basePath: string;
  brandId: string | null;
  periodId: string;
}): string {
  const search = new URLSearchParams();
  if (params.brandId) search.set("brand", params.brandId);
  search.set("period", params.periodId);
  return `${params.basePath}?${search.toString()}`;
}

function Pill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

type BadgeVariant = NonNullable<React.ComponentProps<typeof Badge>["variant"]>;

const SOURCE_STYLE: Record<
  DashboardSnapshot["source"]["mode"],
  { icon: typeof Database; badge: BadgeVariant }
> = {
  preview: { icon: FlaskConical, badge: "warning" },
  live: { icon: CheckCircle2, badge: "success" },
  unavailable: { icon: PlugZap, badge: "secondary" },
  error: { icon: AlertTriangle, badge: "destructive" },
};

export function DashboardToolbar({
  snapshot,
  basePath = "/",
  title = "Apex Dashboard",
  subtitle = "Firemní přehled outreachu napříč brandy Effitex, Replion, Eniq a Speekly.",
}: {
  snapshot: DashboardSnapshot;
  /** Route the filter links point back to. */
  basePath?: string;
  title?: string;
  subtitle?: string;
}) {
  const { source, filters, period, availableBrands, availablePeriods, latestImportRun } = snapshot;
  const style = SOURCE_STYLE[source.mode];
  const SourceIcon = style.icon;

  return (
    <div className="mb-6 space-y-4">
      {/* --- Preview banner: must be impossible to miss ------------------- */}
      {shouldShowPreviewBadge(snapshot) ? (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 sm:flex-row sm:items-center sm:gap-3"
        >
          <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-warning px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-warning-foreground">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden />
            Preview data
          </span>
          <p className="text-sm font-medium text-foreground">
            Nejde o živá produkční čísla. Všechny hodnoty níže jsou smyšlená
            ukázková data pro vývoj.
          </p>
        </div>
      ) : null}

      {/* --- Title + filters --------------------------------------------- */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted/60 p-0.5"
            role="group"
            aria-label="Období"
          >
            {availablePeriods.map((p) => (
              <Pill
                key={p.id}
                href={buildHref({ basePath, brandId: filters.brandId, periodId: p.id })}
                active={filters.periodId === p.id}
              >
                {p.label.replace("Posledních ", "").replace("Poslední ", "")}
              </Pill>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface-muted/60 p-0.5"
            role="group"
            aria-label="Brand"
          >
            <Pill
              href={buildHref({ basePath, brandId: null, periodId: filters.periodId })}
              active={filters.brandId === null}
            >
              Všechny brandy
            </Pill>
            {availableBrands.map((b) => (
              <Pill
                key={b.id}
                href={buildHref({ basePath, brandId: b.id, periodId: filters.periodId })}
                active={filters.brandId === b.id}
              >
                {b.displayName}
              </Pill>
            ))}
          </div>
        </div>
      </div>

      {/* --- Source status strip ----------------------------------------- */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <SourceIcon className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Zdroj dat
          </span>
          <Badge variant={style.badge}>{source.label}</Badge>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Období
          </span>
          <span className="text-xs tabular text-foreground">
            {period.months > 0 ? `${period.fromMonth} → ${period.toMonth}` : "—"}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <Database className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Poslední import
          </span>
          {latestImportRun ? (
            <span className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="tabular text-foreground">
                {formatDate(latestImportRun.completedAt)}
              </span>
              <Badge variant="secondary">{latestImportRun.status}</Badge>
              <span className="tabular text-muted-foreground">
                {num(latestImportRun.fetchedRows)} řádků
              </span>
              {latestImportRun.isSimulated ? (
                <Badge variant="warning">simulovaný preview běh, neproběhl</Badge>
              ) : null}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              Žádný dokončený import
            </span>
          )}
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">{source.message}</p>
    </div>
  );
}
