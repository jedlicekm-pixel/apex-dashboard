/**
 * THE authoritative dashboard data resolver.
 *
 * Exactly one decision tree, on the server:
 *
 *   preview mode explicitly ON                → preview snapshot
 *   preview OFF + live source available       → live snapshot        (Phase 2)
 *   preview OFF + live source not available   → unavailable snapshot
 *   preview OFF + live source failed          → error snapshot
 *
 * The two rules that matter most:
 *
 *  1. Preview is reachable ONLY through the explicit env gate. A failure of any
 *     other kind never falls back to it — an error returns the `error` mode, and
 *     a missing source returns `unavailable`. Invented numbers must never appear
 *     because something broke.
 *
 *  2. `unavailable` and `error` return `totals: null`, not zeros. The UI renders
 *     an empty state. A zero would be a claim about reality.
 *
 * Phase 1 note: the live branch is intentionally NOT wired to Google Sheets. It
 * inspects configuration presence only and never performs a request, so simply
 * rendering the dashboard can never touch the external source.
 */

import { BRANDS } from "@/server/config/brands";
import { getSheetsEnvStatus } from "@/server/config/env";
import type { BrandId } from "@/server/domain";
import {
  DASHBOARD_PERIODS,
  isDashboardPeriodId,
  type DashboardDataMode,
  type DashboardPeriodId,
  type DashboardSnapshot,
} from "@/server/dashboard/contract";
import { filtersFrom, PERIOD_LABELS, resolvePeriod } from "@/server/dashboard/derive";
import { evaluatePreviewMode } from "@/server/dashboard/preview-mode";
import { buildPreviewSnapshot } from "@/server/dashboard/preview/build-preview-snapshot";

export const DEFAULT_PERIOD_ID: DashboardPeriodId = "6m";

export interface GetDashboardSnapshotOptions {
  readonly brandId?: BrandId | null;
  readonly periodId?: DashboardPeriodId;
  /** Injectable for tests. Defaults to `process.env`. */
  readonly env?: Record<string, string | undefined>;
  /** Injectable for tests so a snapshot can be compared byte-for-byte. */
  readonly now?: () => string;
}

/**
 * Months the empty-state header still needs so the period switcher renders.
 * Deliberately synthetic and unused for any figure.
 */
const NO_DATA_MONTHS: readonly string[] = [];

function buildNonFigureSnapshot(
  mode: Extract<DashboardDataMode, "unavailable" | "error">,
  params: {
    readonly brandId: BrandId | null;
    readonly periodId: DashboardPeriodId;
    readonly generatedAt: string;
    readonly label: string;
    readonly message: string;
  },
): DashboardSnapshot {
  return {
    source: {
      mode,
      label: params.label,
      isPreview: false,
      hasFigures: false,
      lastSuccessfulImportAt: null,
      importRunStatus: null,
      message: params.message,
    },
    generatedAt: params.generatedAt,
    period: resolvePeriod(params.periodId, NO_DATA_MONTHS),
    filters: filtersFrom(params.brandId, params.periodId),
    // null, never 0 — there is nothing to report.
    totals: null,
    rates: null,
    brands: [],
    owners: [],
    trend: [],
    funnel: [],
    trendByBrand: [],
    funnelByBrand: [],
    dataQuality: null,
    latestImportRun: null,
    availableBrands: BRANDS.map((b) => ({ id: b.id, displayName: b.displayName })),
    availablePeriods: DASHBOARD_PERIODS.map((id) => ({ id, label: PERIOD_LABELS[id] })),
  };
}

export function getDashboardSnapshot(
  options: GetDashboardSnapshotOptions = {},
): DashboardSnapshot {
  const env = options.env ?? process.env;
  const now = options.now ?? (() => new Date().toISOString());
  const generatedAt = now();
  const brandId = options.brandId ?? null;
  const periodId = isDashboardPeriodId(options.periodId) ? options.periodId : DEFAULT_PERIOD_ID;

  // --- 1. the explicit preview gate, and nothing else ---------------------
  const preview = evaluatePreviewMode(env);
  if (preview.enabled) {
    return buildPreviewSnapshot({ brandId, periodId, generatedAt });
  }

  // --- 2. live source ------------------------------------------------------
  // Phase 1 checks configuration PRESENCE only. It performs no request, so
  // rendering the dashboard cannot read from or write to Google Sheets.
  try {
    const sheets = getSheetsEnvStatus();
    if (!sheets.configured) {
      return buildNonFigureSnapshot("unavailable", {
        brandId,
        periodId,
        generatedAt,
        label: "Zdroj nepřipojen",
        message:
          "Zdroj dat zatím není připojený, takže živé metriky nejsou dostupné. " +
          "Chybí konfigurace přístupu ke Google Sheets. Nejde o chybu na tvé " +
          "straně — napojení reálných dat je samostatná fáze 2.",
      });
    }

    // Credentials exist, but the live read is deliberately not implemented in
    // this phase. Reporting `unavailable` is the honest answer; falling back to
    // preview or to a benchmark here would be exactly the bug we are avoiding.
    return buildNonFigureSnapshot("unavailable", {
      brandId,
      periodId,
      generatedAt,
      label: "Zdroj nepřipojen",
      message:
        "Přístup ke Google Sheets je nakonfigurovaný, ale načítání živých dat " +
        "je součástí fáze 2 a v této verzi ještě není zapojené. Dokud fáze 2 " +
        "neproběhne, dashboard vědomě nezobrazuje žádná čísla.",
    });
  } catch (error) {
    // A failure NEVER becomes preview data.
    const detail = error instanceof Error ? error.message : "neznámá chyba";
    return buildNonFigureSnapshot("error", {
      brandId,
      periodId,
      generatedAt,
      label: "Chyba zdroje",
      message:
        `Kontrola datového zdroje selhala: ${detail}. Dashboard v tomto stavu ` +
        "nezobrazuje žádná čísla a nepřepíná se na ukázková data.",
    });
  }
}
