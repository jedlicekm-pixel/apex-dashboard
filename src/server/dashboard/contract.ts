/**
 * THE dashboard data contract.
 *
 * One shape describes what the overview renders, whatever the source is:
 * deterministic preview data today, live Sheets-derived data in Phase 2. The
 * React components render this contract and nothing else — they must never
 * branch on "is this preview?" to decide what a metric means.
 *
 * Everything that could be absent is explicitly nullable. A missing value is
 * `null`, never `0`: "we measured zero" and "we have no data" are different
 * statements and the UI renders them differently.
 */

import type { BrandId, ImportRunStatus, PersonId } from "@/server/domain";

// ---------------------------------------------------------------------------
// Source
// ---------------------------------------------------------------------------

/**
 * Where the numbers came from.
 *
 *   preview      deterministic invented data, explicitly switched on locally
 *   live         real data derived from the connected source (Phase 2)
 *   unavailable  no source connected — show the empty state, never a zero
 *   error        a connected source failed — never silently falls back to preview
 */
export type DashboardDataMode = "preview" | "live" | "unavailable" | "error";

export interface DashboardDataSource {
  readonly mode: DashboardDataMode;
  /** Short human label, e.g. "Preview data". */
  readonly label: string;
  /** Convenience mirror of `mode === "preview"` for the badge. */
  readonly isPreview: boolean;
  /** True when figures may be rendered at all. */
  readonly hasFigures: boolean;
  readonly lastSuccessfulImportAt: string | null;
  readonly importRunStatus: ImportRunStatus | null;
  /** Longer explanation shown in the header and in the empty state. */
  readonly message: string;
}

export interface ImportRunSummary {
  readonly id: string;
  readonly status: ImportRunStatus;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly spreadsheetId: string;
  readonly transformRulesVersion: string;
  readonly fetchedRows: number;
  readonly validRows: number;
  readonly rejectedRows: number;
  readonly ambiguousRows: number;
  readonly error: string | null;
  /**
   * True when this run never actually happened — a simulated preview run.
   * The header must say so, so nobody reads it as a completed import.
   */
  readonly isSimulated: boolean;
}

// ---------------------------------------------------------------------------
// Period + filters
// ---------------------------------------------------------------------------

export const DASHBOARD_PERIODS = ["3m", "6m", "12m"] as const;
export type DashboardPeriodId = (typeof DASHBOARD_PERIODS)[number];

export function isDashboardPeriodId(value: string | undefined): value is DashboardPeriodId {
  return value !== undefined && (DASHBOARD_PERIODS as readonly string[]).includes(value);
}

export interface DashboardPeriod {
  readonly id: DashboardPeriodId;
  readonly label: string;
  /** Number of monthly buckets the period covers. */
  readonly months: number;
  /** First month in the window, `YYYY-MM`. */
  readonly fromMonth: string;
  /** Last month in the window, `YYYY-MM`. */
  readonly toMonth: string;
  /**
   * True when a full window of the same length precedes this one, so a
   * period-over-period change is actually computable.
   */
  readonly hasComparablePreviousPeriod: boolean;
}

export interface DashboardFilters {
  /** `null` = all brands. */
  readonly brandId: BrandId | null;
  readonly periodId: DashboardPeriodId;
}

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

/**
 * Account counts, kept as three DIFFERENT numbers on purpose.
 *
 * One business account can be worked by several owners, so "how many accounts do
 * we have" and "how many account–owner relationships are there" are not the same
 * question. Collapsing them into a single `businessAccounts` field is what made
 * the old total inflated: it summed per-owner counts and therefore counted a
 * shared account once per owner.
 *
 * Deduplication happens on account identity in the data layer (see
 * `derive.ts#accountMetricsForLanes`), not by dividing or estimating in the UI.
 */
export interface DashboardAccountMetrics {
  /**
   * Distinct account identities in scope. A shared account counts ONCE.
   * This is the headline "obchodní účty" figure.
   */
  readonly uniqueAccounts: number;
  /**
   * Account–owner relationships. A shared account counts once PER owner, so
   * this can legitimately exceed `uniqueAccounts`.
   */
  readonly assignedAccounts: number;
  /** Distinct accounts assigned to more than one owner. */
  readonly multiOwnerAccounts: number;
}

/**
 * STOCK metrics — a position "as of" the snapshot, not a sum over the period.
 * Changing the period does not change them; the UI labels them accordingly.
 */
export interface DashboardStockMetrics {
  /** Source rows. NOT a count of unique companies. */
  readonly rawLeadRows: number;
  /** Deduplicated account counts. See `DashboardAccountMetrics`. */
  readonly accounts: DashboardAccountMetrics;
  readonly uniqueEmails: number;
  /** All-time contacted rows. */
  readonly contactedTotal: number;
  /** rawLeadRows − contactedTotal. */
  readonly uncontactedTotal: number;
  readonly invalidRows: number;
  readonly blockedRows: number;
  readonly duplicateRows: number;
  /** uncontactedTotal − invalid − blocked − duplicate. Currently workable. */
  readonly availableBrandLeads: number;
  readonly reviewItems: number;
}

/** FLOW metrics — summed over the selected period. */
export interface DashboardFlowMetrics {
  readonly contacted: number;
  /** Genuine human replies only. Auto-replies/OOO/bounces are excluded. */
  readonly replies: number;
  readonly interested: number;
  readonly meetingsBooked: number;
  readonly meetingsHeld: number;
  readonly clientsWon: number;
  readonly clientsLost: number;
}

export interface DashboardTotals {
  readonly stock: DashboardStockMetrics;
  readonly current: DashboardFlowMetrics;
  /**
   * The immediately preceding window of equal length, when one exists in the
   * data. `null` otherwise — no invented comparison.
   */
  readonly previous: DashboardFlowMetrics | null;
}

// ---------------------------------------------------------------------------
// Breakdowns
// ---------------------------------------------------------------------------

/**
 * A conversion ratio with an explicit denominator.
 * `value` is `null` whenever the denominator is 0 — never NaN, never Infinity,
 * never a misleading 0 %.
 */
export interface ConversionRate {
  readonly value: number | null;
  readonly numerator: number;
  readonly denominator: number;
  /** e.g. "odpovědi ÷ osloveno" */
  readonly formula: string;
}

export interface DashboardRates {
  readonly replyRate: ConversionRate;
  readonly interestRate: ConversionRate;
  readonly meetingRate: ConversionRate;
  readonly winRate: ConversionRate;
}

export interface BrandPerformance {
  readonly brandId: BrandId;
  readonly displayName: string;
  readonly hasLeadSheet: boolean;
  readonly hasMailbox: boolean;
  readonly ownerCount: number;
  readonly stock: DashboardStockMetrics;
  readonly flow: DashboardFlowMetrics;
  readonly rates: DashboardRates;
}

export interface OwnerPerformance {
  /** `null` for brands that have no assigned outreach owner yet. */
  readonly ownerId: PersonId | null;
  readonly displayName: string;
  readonly brandId: BrandId;
  readonly brandDisplayName: string;
  readonly hasMailbox: boolean;
  readonly stock: DashboardStockMetrics;
  /**
   * How many of this owner's assigned accounts are also assigned to at least
   * one other owner of the same brand. Lets the owner table say "z toho X
   * sdílených" instead of implying every row is exclusive.
   */
  readonly sharedAccounts: number;
  readonly flow: DashboardFlowMetrics;
  readonly rates: DashboardRates;
}

export interface DashboardTrendPoint {
  /** `YYYY-MM`. */
  readonly month: string;
  /** Localised short label, e.g. "úno 26". */
  readonly label: string;
  readonly contacted: number;
  readonly replies: number;
  readonly meetingsBooked: number;
  readonly clientsWon: number;
}

export const FUNNEL_STAGE_IDS = [
  "availablePool",
  "contacted",
  "replied",
  "interested",
  "meetingBooked",
  "clientWon",
] as const;

export type FunnelStageId = (typeof FUNNEL_STAGE_IDS)[number];

export interface DashboardFunnelStage {
  readonly id: FunnelStageId;
  readonly label: string;
  readonly hint: string;
  readonly count: number;
  /** Share of the previous stage. `null` for the first stage or a 0 divisor. */
  readonly ofPrevious: number | null;
  /** Share of the funnel base. `null` when the base is 0. */
  readonly ofPool: number | null;
}

export interface BrandTrend {
  readonly brandId: BrandId;
  readonly displayName: string;
  readonly points: readonly DashboardTrendPoint[];
}

export interface BrandFunnel {
  readonly brandId: BrandId;
  readonly displayName: string;
  readonly stages: readonly DashboardFunnelStage[];
}

export interface DashboardDataQuality {
  readonly rawLeadRows: number;
  readonly uniqueEmails: number;
  readonly invalidRows: number;
  readonly blockedRows: number;
  readonly duplicateRows: number;
  readonly reviewItems: number;
  /** rawLeadRows − uniqueEmails, i.e. rows sharing an address. */
  readonly rowsWithoutUniqueEmail: number;
}

// ---------------------------------------------------------------------------
// The snapshot
// ---------------------------------------------------------------------------

export interface DashboardSnapshot {
  readonly source: DashboardDataSource;
  readonly generatedAt: string;
  readonly period: DashboardPeriod;
  readonly filters: DashboardFilters;
  /** `null` in `unavailable` / `error` mode — the UI shows the empty state. */
  readonly totals: DashboardTotals | null;
  readonly rates: DashboardRates | null;
  readonly brands: readonly BrandPerformance[];
  readonly owners: readonly OwnerPerformance[];
  readonly trend: readonly DashboardTrendPoint[];
  readonly funnel: readonly DashboardFunnelStage[];
  /**
   * Per-brand monthly series and per-brand funnels. Used by `/performance` for
   * side-by-side comparison, which the aggregated `trend` and `funnel` cannot
   * show. Derived by the same functions, so no second model exists.
   */
  readonly trendByBrand: readonly BrandTrend[];
  readonly funnelByBrand: readonly BrandFunnel[];
  readonly dataQuality: DashboardDataQuality | null;
  readonly latestImportRun: ImportRunSummary | null;
  /** Brands offered in the filter, always all four. */
  readonly availableBrands: readonly { readonly id: BrandId; readonly displayName: string }[];
  readonly availablePeriods: readonly { readonly id: DashboardPeriodId; readonly label: string }[];
}

/**
 * Whether the prominent "PREVIEW DATA" banner must be rendered.
 *
 * Exported as a function rather than inlined in the component so the rule is
 * unit-testable without a DOM: the toolbar renders the banner if and only if
 * this returns true.
 */
export function shouldShowPreviewBadge(snapshot: DashboardSnapshot): boolean {
  return snapshot.source.isPreview;
}
