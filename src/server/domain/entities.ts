/**
 * Domain entities.
 *
 * Core modelling decisions (see docs/ARCHITECTURE-PHASE-1.md for the reasoning):
 *
 *   Company     one real organisation, regardless of how many of our brands
 *               approach it. Counted ONCE in "unique companies".
 *   BrandLead   one commercial opportunity = company × brand. Decathlon
 *               approached by Effitex and by Eniq is ONE company and TWO brand
 *               leads. Unique constraint on (companyId, brandId).
 *   Contact     a person / contact point at a company. Belongs to the company,
 *               NOT to a brand lead, so contacts are not duplicated just
 *               because several brands work the same company.
 *
 * Every brand-scoped object carries an explicit `brandId`. Brand is never
 * re-derived from a sheet title, a person, or a mailbox address.
 */

import type {
  BrandLeadStatus,
  CampaignStatus,
  DataOrigin,
  DeliveryStatus,
  EventSource,
  ImportRunStatus,
  InboundClassification,
  LeadEventType,
  MailboxProvider,
  SequenceStep,
} from "@/server/domain/enums";

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

export type BrandId = "effitex" | "replion" | "eniq" | "speekly";

/** Stable internal slug for a person, e.g. "mikeska". Never brand-encoded. */
export type PersonId = string;

export type CompanyId = string;
export type ContactId = string;
export type BrandLeadId = string;
export type CampaignId = string;
export type MailboxId = string;
export type SentMessageId = string;
export type InboundMessageId = string;
export type LeadEventId = string;
export type ImportRunId = string;

/** ISO-8601 timestamp string. Matches the existing codebase convention. */
export type IsoDateTime = string;
/** ISO date, `YYYY-MM-DD`. */
export type IsoDate = string;

/** Created/updated pair, following the existing `createdAt` convention. */
export interface Timestamps {
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
}

// ---------------------------------------------------------------------------
// Brand / people
// ---------------------------------------------------------------------------

export interface Brand {
  readonly id: BrandId;
  readonly slug: string;
  readonly displayName: string;
  readonly isActive: boolean;
  /**
   * When outreach for this brand actually started. `null` means "not started".
   * Needed so a zero can be read as "we have not begun" rather than "we are
   * failing" — Eniq and Speekly are in exactly that position.
   */
  readonly outreachStartedOn: IsoDate | null;
}

export interface Person {
  readonly id: PersonId;
  readonly firstName: string;
  readonly lastName: string;
  readonly isActive: boolean;
}

/** Join entity — a person may belong to several brands. */
export interface BrandMembership {
  readonly personId: PersonId;
  readonly brandId: BrandId;
  readonly role: string;
  readonly isActive: boolean;
}

// ---------------------------------------------------------------------------
// Mailbox
// ---------------------------------------------------------------------------

export interface Mailbox {
  readonly id: MailboxId;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  /**
   * The address, loaded from server configuration only. `null` means the
   * address is NOT configured — it is never guessed from a name, a brand or a
   * sheet title.
   */
  readonly emailAddress: string | null;
  readonly provider: MailboxProvider;
  readonly isActive: boolean;
  /**
   * Name of the environment variable holding the credentials — a reference
   * only. Secrets themselves never enter the domain model, an API response or
   * a log line.
   */
  readonly credentialsRef: string | null;
}

// ---------------------------------------------------------------------------
// Company / contact / brand lead
// ---------------------------------------------------------------------------

/**
 * An outreach target — a business account.
 *
 * PHASE 1.1 SEMANTIC CHANGE: this is deliberately NOT "one legal entity".
 * Hotels, branches, franchises, brands and business units share a domain while
 * being separate opportunities, so four Clarion hotels are four Companies even
 * though they answer on one website. `organizationDomain` groups them for
 * reporting without ever merging them.
 *
 * A dedicated `Organization` entity is the natural next step; it was not
 * introduced here because the grouping key already carries the information and
 * the split would have churned every layer for no additional safety.
 */
export interface Company {
  readonly id: CompanyId;
  readonly displayName: string;
  /** Diacritics-stripped, lower-cased, legal-suffix-trimmed name. */
  readonly normalizedName: string;
  readonly website: string | null;
  /** Registrable domain extracted from the website, e.g. `decathlon.cz`. */
  readonly primaryDomain: string | null;
  /**
   * Domain shared with sibling accounts of the same organisation. Used for
   * GROUPING and reporting only — never as a merge key.
   */
  readonly organizationDomain: string | null;
  /**
   * Deterministic identity key. Only a domain **plus** a name produces a
   * mergeable key; every weaker signal yields a row-unique key.
   * See `transform/dedupe.ts`.
   */
  readonly identityKey: string;
  readonly origin: DataOrigin;
  readonly timestamps: Timestamps;
}

export interface Contact {
  readonly id: ContactId;
  readonly companyId: CompanyId;
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly email: string | null;
  /** Lower-cased, trimmed e-mail. The deduplication key for contacts. */
  readonly normalizedEmail: string | null;
  readonly phone: string | null;
  readonly jobTitle: string | null;
  readonly origin: DataOrigin;
  readonly timestamps: Timestamps;
}

export interface BrandLead {
  readonly id: BrandLeadId;
  readonly companyId: CompanyId;
  readonly brandId: BrandId;
  readonly ownerId: PersonId | null;
  readonly status: BrandLeadStatus;
  readonly primaryContactId: ContactId | null;
  /** Free-form provenance label, e.g. `sheets:MIKESKA FIRMY LEADY`. */
  readonly source: string;
  readonly timestamps: Timestamps;
}

// ---------------------------------------------------------------------------
// Campaign / messages
// ---------------------------------------------------------------------------

export interface Campaign {
  readonly id: CampaignId;
  readonly brandId: BrandId;
  readonly mailboxId: MailboxId;
  readonly ownerId: PersonId | null;
  readonly name: string;
  readonly status: CampaignStatus;
  readonly timestamps: Timestamps;
}

export interface SentMessage {
  readonly id: SentMessageId;
  readonly brandId: BrandId;
  readonly brandLeadId: BrandLeadId;
  readonly contactId: ContactId | null;
  readonly campaignId: CampaignId | null;
  readonly mailboxId: MailboxId;
  /**
   * RFC 5322 `Message-ID` of the sent mail, WITHOUT angle brackets.
   * This is what inbound `In-Reply-To` is matched against.
   */
  readonly messageId: string;
  readonly subject: string | null;
  readonly sequenceStep: SequenceStep;
  readonly sentAt: IsoDateTime;
  readonly deliveryStatus: DeliveryStatus;
}

export interface InboundMessage {
  readonly id: InboundMessageId;
  readonly brandId: BrandId;
  /** `Message-ID` of the inbound mail, without angle brackets. */
  readonly messageId: string;
  /** `In-Reply-To` header, without angle brackets. */
  readonly inReplyTo: string | null;
  /** `References` header split into individual ids, without angle brackets. */
  readonly references: readonly string[];
  readonly fromAddress: string | null;
  readonly toAddress: string | null;
  readonly receivedAt: IsoDateTime;
  readonly classification: InboundClassification;
  /** The sent message this is a reply to, `null` when no header match exists. */
  readonly matchedSentMessageId: SentMessageId | null;
  readonly brandLeadId: BrandLeadId | null;
}

// ---------------------------------------------------------------------------
// Append-only event log
// ---------------------------------------------------------------------------

/**
 * One immutable business fact.
 *
 * Append-only: rows are never updated or deleted in normal operation. A mistake
 * is fixed by appending a `CORRECTION` event that references the original, so
 * the full history stays reconstructible.
 */
export interface LeadEvent {
  readonly id: LeadEventId;
  readonly brandId: BrandId;
  readonly brandLeadId: BrandLeadId;
  readonly companyId: CompanyId | null;
  readonly contactId: ContactId | null;
  readonly sentMessageId: SentMessageId | null;
  readonly inboundMessageId: InboundMessageId | null;
  readonly type: LeadEventType;
  /** When the fact actually happened in the real world. */
  readonly occurredAt: IsoDateTime;
  /** When we wrote it down. Never equal to `occurredAt` by assumption. */
  readonly recordedAt: IsoDateTime;
  readonly source: EventSource;
  /** Who/what caused it: a person id, `"system"`, an integration name. */
  readonly actor: string;
  /** Structured, non-secret detail. Must never carry credentials. */
  readonly metadata: Readonly<Record<string, string | number | boolean | null>>;
  /** De-duplication key for repeated ingestion of the same external fact. */
  readonly idempotencyKey: string | null;
  /** Set on a CORRECTION event: the event being corrected. */
  readonly correctsEventId: LeadEventId | null;
}

// ---------------------------------------------------------------------------
// Import runs
// ---------------------------------------------------------------------------

/**
 * One read of the source spreadsheet — an immutable snapshot boundary.
 *
 * Why this exists: without it, a partially-loaded read and a complete one can
 * blend into a single set of figures, and the dashboard silently reports a
 * number that never existed at any point in time. Every `SheetSourceRow`
 * belongs to exactly one run, and production metrics are always computed from
 * ONE run whose status is COMPLETED.
 */
export interface ImportRun {
  readonly id: ImportRunId;
  readonly startedAt: IsoDateTime;
  /** Set when the run reaches a terminal state; `null` while RUNNING. */
  readonly completedAt: IsoDateTime | null;
  readonly status: ImportRunStatus;
  readonly spreadsheetId: string;
  /**
   * Version of the transformation rules that produced this run. Two runs made
   * with different rules are not comparable, so the version travels with the
   * data instead of being assumed.
   */
  readonly transformRulesVersion: string;
  readonly counts: ImportRunCounts;
  /** Failure reason, free of secret material. `null` on success. */
  readonly error: string | null;
}

export interface ImportRunCounts {
  /** Every row returned by the API, blanks included. */
  readonly fetchedRows: number;
  /** Rows that parsed into a usable lead. */
  readonly validRows: number;
  /** Rows rejected — not a lead row, or a validation error. */
  readonly rejectedRows: number;
  /** Rows whose account identity could not be determined deterministically. */
  readonly ambiguousRows: number;
}

export const EMPTY_IMPORT_RUN_COUNTS: ImportRunCounts = {
  fetchedRows: 0,
  validRows: 0,
  rejectedRows: 0,
  ambiguousRows: 0,
};

// ---------------------------------------------------------------------------
// Source lineage
// ---------------------------------------------------------------------------

/**
 * Traceability from a domain candidate back to the exact spreadsheet row it
 * came from. Kept for every parsed row, including rejected ones, so any number
 * on the dashboard can be walked back to its origin.
 */
export interface SheetSourceRow {
  /**
   * The import this row belongs to. Mandatory: a metric must never mix rows
   * from two different reads of the spreadsheet.
   */
  readonly importRunId: ImportRunId;
  readonly spreadsheetId: string;
  readonly sheetName: string;
  /** 1-based row number as shown in the Google Sheets UI. */
  readonly rowNumber: number;
  /** Raw cell values exactly as read, before any normalization. */
  readonly rawValues: Readonly<Record<string, string>>;
  /** Stable digest of `rawValues`, for change detection without storing PII. */
  readonly rawFingerprint: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly fetchedAt: IsoDateTime;
}
