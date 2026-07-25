/**
 * Domain enumerations.
 *
 * Implemented as `as const` arrays + literal unions rather than TypeScript
 * `enum`, to match the existing codebase style (see `src/types/index.ts`) and
 * to stay compatible with `isolatedModules`.
 */

// ---------------------------------------------------------------------------
// Lead status
// ---------------------------------------------------------------------------

/**
 * Status of a brand lead — the current position of one company × brand
 * opportunity.
 *
 * IMPORTANT: status is a convenience projection. The authoritative history is
 * the append-only event log (`LeadEvent`). Status must never be the only place
 * a business fact is recorded.
 */
export const BRAND_LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "REPLIED",
  "INTERESTED",
  "MEETING_BOOKED",
  "MEETING_HELD",
  "CLIENT_WON",
  "CLIENT_LOST",
  "INVALID_LEAD",
  "DO_NOT_SEND",
  "DO_NOT_CONTACT",
] as const;

export type BrandLeadStatus = (typeof BRAND_LEAD_STATUSES)[number];

/**
 * Statuses that permanently disqualify a lead from outreach. Used by the
 * `availableLead` rule.
 */
export const DISQUALIFYING_STATUSES = [
  "INVALID_LEAD",
  "DO_NOT_SEND",
  "DO_NOT_CONTACT",
] as const satisfies readonly BrandLeadStatus[];

export type DisqualifyingStatus = (typeof DISQUALIFYING_STATUSES)[number];

export function isDisqualifyingStatus(
  status: BrandLeadStatus,
): status is DisqualifyingStatus {
  return (DISQUALIFYING_STATUSES as readonly BrandLeadStatus[]).includes(status);
}

// ---------------------------------------------------------------------------
// Legacy Google Sheets lead status (read-only source vocabulary)
// ---------------------------------------------------------------------------

/**
 * The `Lead Status` values that appear in the legacy spreadsheet. Kept separate
 * from `BrandLeadStatus` on purpose: this is an external vocabulary we read,
 * not one we own.
 */
export const LEGACY_ANSWERED_STATUSES = [
  "ANSWERED_FIRST",
  "ANSWERED_SECOND",
  "ANSWERED_THIRD",
] as const;

export type LegacyAnsweredStatus = (typeof LEGACY_ANSWERED_STATUSES)[number];

export const LEGACY_EXCLUDED_STATUSES = [
  "INVALID_LEAD",
  "DO_NOT_SEND",
  "DO_NOT_CONTACT",
] as const;

export type LegacyExcludedStatus = (typeof LEGACY_EXCLUDED_STATUSES)[number];

// ---------------------------------------------------------------------------
// Outreach sequence
// ---------------------------------------------------------------------------

export const SEQUENCE_STEPS = ["FIRST", "SECOND", "THIRD"] as const;
export type SequenceStep = (typeof SEQUENCE_STEPS)[number];

// ---------------------------------------------------------------------------
// Inbound message classification
// ---------------------------------------------------------------------------

/**
 * How an inbound e-mail was classified.
 *
 * Only `HUMAN_REPLY` may ever be counted as "replied". Automatic traffic gets
 * its own classification so it stays visible instead of inflating reply rates.
 */
export const INBOUND_CLASSIFICATIONS = [
  "HUMAN_REPLY",
  "AUTO_REPLY",
  "OUT_OF_OFFICE",
  "BOUNCE",
  "DELIVERY_FAILURE",
  "SYSTEM",
  "UNKNOWN",
] as const;

export type InboundClassification = (typeof INBOUND_CLASSIFICATIONS)[number];

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/**
 * Append-only event types.
 *
 * Deliberately distinct concepts — none of these may be inferred from another:
 *   REPLIED         a human wrote back (any sentiment, including a refusal)
 *   INTERESTED      the reply expressed real commercial interest
 *   MEETING_BOOKED  a meeting was confirmed
 *   MEETING_HELD    the meeting actually took place
 *   CLIENT_WON      paid cooperation was agreed / signed / ordered in writing
 *   CLIENT_LOST     the opportunity was closed unsuccessfully
 */
export const LEAD_EVENT_TYPES = [
  "IMPORTED",
  "CONTACTED",
  "REPLIED",
  "INTERESTED",
  "MEETING_BOOKED",
  "MEETING_HELD",
  "CLIENT_WON",
  "CLIENT_LOST",
  "AUTO_REPLY",
  "OUT_OF_OFFICE",
  "BOUNCE",
  "DELIVERY_FAILURE",
  "MARKED_INVALID",
  "MARKED_DO_NOT_CONTACT",
  /** Compensating entry used to correct an earlier event without deleting it. */
  "CORRECTION",
] as const;

export type LeadEventType = (typeof LEAD_EVENT_TYPES)[number];

/**
 * Where an event came from. Every event must declare its source: a meeting can
 * be booked by e-mail, by phone, in person or through Calendly, and the
 * dashboard must never imply Calendly is the only channel.
 */
export const EVENT_SOURCES = [
  "SHEETS_IMPORT",
  "IMAP",
  "MANUAL",
  "CALENDLY",
  "SYSTEM",
] as const;

export type EventSource = (typeof EVENT_SOURCES)[number];

/** Where a piece of company/contact data originally came from. */
export const DATA_ORIGINS = ["LEGACY_SHEETS", "MANUAL", "IMPORT", "UNKNOWN"] as const;
export type DataOrigin = (typeof DATA_ORIGINS)[number];

export const MAILBOX_PROVIDERS = ["IMAP_SMTP", "GMAIL", "OUTLOOK", "UNKNOWN"] as const;
export type MailboxProvider = (typeof MAILBOX_PROVIDERS)[number];

export const CAMPAIGN_STATUSES = ["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/**
 * Lifecycle of one read of the source spreadsheet.
 *
 * Only `COMPLETED` may ever feed production metrics. A `RUNNING` run is by
 * definition partial and a `FAILED` one is untrustworthy — showing either would
 * publish a number that was never true.
 */
export const IMPORT_RUN_STATUSES = ["RUNNING", "COMPLETED", "FAILED"] as const;
export type ImportRunStatus = (typeof IMPORT_RUN_STATUSES)[number];

/** The only status that may be used as a metrics snapshot. */
export const REPORTABLE_IMPORT_RUN_STATUS = "COMPLETED" satisfies ImportRunStatus;

export const DELIVERY_STATUSES = [
  "UNKNOWN",
  "SENT",
  "DELIVERED",
  "BOUNCED",
  "FAILED",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
