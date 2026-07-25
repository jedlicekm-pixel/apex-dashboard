/**
 * New DOMAIN metrics — counted over the normalized model and the append-only
 * event log, not over spreadsheet rows.
 *
 * The honesty rule this module exists to enforce: a metric with no evidence is
 * reported as NOT_RECORDED with a reason, never as an estimate and never as a
 * zero that looks like a measurement. `interested`, `meeting_booked`,
 * `meeting_held`, `client_won` and `client_lost` are currently not recorded
 * anywhere, so that is exactly what the dashboard will say.
 */

import type { BrandId, LeadEventType } from "@/server/domain";
import type { UnitOfWork } from "@/server/repositories/types";
import type { TransformOutput } from "@/server/transform/pipeline";
import { assertSingleImportRun } from "@/server/transform/pipeline";

/** A metric that may legitimately have no data behind it. */
export type MetricValue =
  | { readonly status: "COUNTED"; readonly value: number }
  | { readonly status: "NOT_RECORDED"; readonly value: null; readonly reason: string };

export function counted(value: number): MetricValue {
  return { status: "COUNTED", value };
}

export function notRecorded(reason: string): MetricValue {
  return { status: "NOT_RECORDED", value: null, reason };
}

/** Reasons reused across metrics, so the wording stays consistent in the UI. */
export const NOT_RECORDED_REASONS = {
  needsManualEvent:
    "not recorded anywhere yet — this fact has to be entered by a person " +
    "(or imported from a confirmed source) as an event",
  needsInboundMatching:
    "not recorded anywhere yet — requires inbound mail matched by In-Reply-To " +
    "to a sent Message-ID and classified as a human reply",
} as const;

export interface DomainMetrics {
  /**
   * Distinct outreach targets (accounts). One account worked by 2 brands counts
   * ONCE. Four Clarion hotels on one domain count as FOUR — see
   * `transform/dedupe.ts`.
   */
  readonly uniqueCompanies: number;
  /**
   * Distinct shared-organisation domains. Reported ALONGSIDE `uniqueCompanies`
   * so a group with many branches is visible without those branches ever being
   * merged into one opportunity.
   */
  readonly uniqueOrganizationDomains: number;
  /** company × brand opportunities. That same company counts once PER brand. */
  readonly brandLeads: number;
  readonly uniqueContacts: number;
  /** Brand leads satisfying the availableLead rule. */
  readonly availableBrandLeads: number;
  /** Rows rejected because (company × brand) was already present. */
  readonly duplicateBrandLeadRows: number;
  /** Rows whose company identity could not be determined deterministically. */
  readonly ambiguousRecords: number;

  readonly replied: MetricValue;
  readonly interested: MetricValue;
  readonly meetingBooked: MetricValue;
  readonly meetingHeld: MetricValue;
  readonly clientWon: MetricValue;
  readonly clientLost: MetricValue;
}

/**
 * Count distinct brand leads carrying an event of `type`.
 *
 * Counting LEADS rather than EVENTS is what the business means: three replies
 * from one company is one company that replied.
 */
function countFromEvents(
  work: UnitOfWork | null,
  type: LeadEventType,
  brandId: BrandId | undefined,
  emptyReason: string,
): MetricValue {
  if (!work) return notRecorded(emptyReason);
  const count = work.events.countDistinctBrandLeadsByType(type, brandId);
  // Zero events of this type means nothing has been recorded, which is a
  // different statement from "we measured zero".
  if (count === 0 && work.events.listByType(type, brandId).length === 0) {
    return notRecorded(emptyReason);
  }
  return counted(count);
}

export interface DomainMetricsInput {
  readonly transform: TransformOutput;
  /**
   * Event/entity store, when one exists. Phase 1 passes `null` for production
   * reporting because nothing is persisted yet; tests pass a populated
   * in-memory unit of work to prove the counting logic.
   */
  readonly work?: UnitOfWork | null;
  readonly brandId?: BrandId;
}

/**
 * @throws MixedSheetInputError when the transform output spans several imports.
 */
export function computeDomainMetrics(input: DomainMetricsInput): DomainMetrics {
  const { transform, brandId } = input;
  // Same snapshot guarantee as the row metrics: one run, or no number at all.
  assertSingleImportRun(transform);
  const work = input.work ?? null;

  const leads = brandId
    ? transform.brandLeads.filter((l) => l.brandId === brandId)
    : transform.brandLeads;

  // Companies are counted from the identity keys actually referenced by the
  // leads in scope, so a per-brand view does not inherit another brand's firms.
  const companyKeys = new Set(leads.filter((l) => !l.isDuplicate).map((l) => l.companyIdentityKey));
  const contactKeys = new Set(
    leads.map((l) => l.primaryContactEmail).filter((e): e is string => e !== null),
  );

  const ambiguous = brandId
    ? transform.dedupeReview.filter((item) =>
        transform.brandLeads.some(
          (lead) =>
            lead.brandId === brandId &&
            lead.lineage.sheetName === item.left.sheetName &&
            lead.lineage.rowNumber === item.left.rowNumber,
        ),
      ).length
    : transform.dedupeReview.length;

  const organizationDomains = new Set(
    transform.companies
      .filter((c) => companyKeys.has(c.identityKey))
      .map((c) => c.organizationDomain)
      .filter((d): d is string => d !== null),
  );

  return {
    uniqueCompanies: companyKeys.size,
    uniqueOrganizationDomains: organizationDomains.size,
    brandLeads: leads.filter((l) => !l.isDuplicate).length,
    uniqueContacts: contactKeys.size,
    availableBrandLeads: leads.filter((l) => l.availability.isAvailable).length,
    duplicateBrandLeadRows: leads.filter((l) => l.isDuplicate).length,
    ambiguousRecords: ambiguous,

    replied: countFromEvents(work, "REPLIED", brandId, NOT_RECORDED_REASONS.needsInboundMatching),
    interested: countFromEvents(work, "INTERESTED", brandId, NOT_RECORDED_REASONS.needsManualEvent),
    meetingBooked: countFromEvents(
      work,
      "MEETING_BOOKED",
      brandId,
      NOT_RECORDED_REASONS.needsManualEvent,
    ),
    meetingHeld: countFromEvents(
      work,
      "MEETING_HELD",
      brandId,
      NOT_RECORDED_REASONS.needsManualEvent,
    ),
    clientWon: countFromEvents(work, "CLIENT_WON", brandId, NOT_RECORDED_REASONS.needsManualEvent),
    clientLost: countFromEvents(work, "CLIENT_LOST", brandId, NOT_RECORDED_REASONS.needsManualEvent),
  };
}
