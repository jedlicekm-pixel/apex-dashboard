/**
 * The `availableLead` rule — the single authoritative definition.
 *
 * A brand lead is AVAILABLE when all of the following hold:
 *   1. no first e-mail has been sent to it yet,
 *   2. its status is not INVALID_LEAD,
 *   3. its status is not DO_NOT_SEND,
 *   4. its status is not DO_NOT_CONTACT,
 *   5. it is not a duplicate (companyId, brandId) combination.
 *
 * DESIGN DECISION: this is a derived predicate, not a stored boolean. A stored
 * flag would drift the moment a message is sent or a status changes, and the
 * business definition would stop being auditable. Any caching added later must
 * be invalidated from the same predicate, never hand-maintained.
 *
 * "Available" is NOT "every row in the spreadsheet" and NOT "every row in the
 * database".
 */

import { isDisqualifyingStatus, type BrandLeadStatus } from "@/server/domain/enums";

/**
 * Minimal shape the rule needs. Accepting a narrow input (rather than a full
 * `BrandLead`) lets the same rule run over freshly parsed candidates and over
 * persisted rows, so the definition cannot fork between the two.
 */
export interface AvailabilityInput {
  readonly status: BrandLeadStatus;
  /** True when at least one first-sequence message has been sent. */
  readonly hasFirstEmailSent: boolean;
  /** True when this (companyId, brandId) pair was already seen. */
  readonly isDuplicate: boolean;
}

export const AVAILABILITY_BLOCKERS = [
  "FIRST_EMAIL_ALREADY_SENT",
  "STATUS_DISQUALIFIED",
  "DUPLICATE_COMPANY_BRAND",
] as const;

export type AvailabilityBlocker = (typeof AVAILABILITY_BLOCKERS)[number];

export interface AvailabilityResult {
  readonly isAvailable: boolean;
  /** Every reason it is unavailable. Empty when available. */
  readonly blockers: readonly AvailabilityBlocker[];
}

export function evaluateAvailability(input: AvailabilityInput): AvailabilityResult {
  const blockers: AvailabilityBlocker[] = [];
  if (input.hasFirstEmailSent) blockers.push("FIRST_EMAIL_ALREADY_SENT");
  if (isDisqualifyingStatus(input.status)) blockers.push("STATUS_DISQUALIFIED");
  if (input.isDuplicate) blockers.push("DUPLICATE_COMPANY_BRAND");
  return { isAvailable: blockers.length === 0, blockers };
}

export function isAvailableLead(input: AvailabilityInput): boolean {
  return evaluateAvailability(input).isAvailable;
}
