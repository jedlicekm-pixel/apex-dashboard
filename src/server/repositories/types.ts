/**
 * Repository contracts.
 *
 * DESIGN DECISION — why interfaces plus an in-memory reference implementation,
 * and no ORM yet:
 * The active project has no database and no ORM (audited in Phase 1). Choosing
 * an engine is coupled to an unanswered hosting decision, and provisioning one
 * would mean running a migration this phase is explicitly not allowed to run.
 * So the contracts and the business constraints are defined here and enforced
 * by `in-memory.ts`, while `src/server/db/schema.sql` records the target
 * relational schema (unique keys, indexes, append-only triggers) that a real
 * adapter must satisfy. Swapping in a Postgres/SQLite adapter later means
 * implementing these interfaces — no call site changes.
 */

import type {
  BrandId,
  BrandLead,
  BrandLeadId,
  Campaign,
  Company,
  CompanyId,
  Contact,
  ContactId,
  InboundMessage,
  LeadEvent,
  LeadEventType,
  Mailbox,
  SentMessage,
  SentMessageId,
} from "@/server/domain";

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Thrown when (companyId, brandId) would be violated. */
export class DuplicateBrandLeadError extends Error {
  readonly companyId: CompanyId;
  readonly brandId: BrandId;
  readonly existingBrandLeadId: BrandLeadId;

  constructor(companyId: CompanyId, brandId: BrandId, existingBrandLeadId: BrandLeadId) {
    super(
      `A brand lead already exists for company ${companyId} and brand ${brandId} ` +
        `(${existingBrandLeadId}). One company × brand may have at most one active lead.`,
    );
    this.name = "DuplicateBrandLeadError";
    this.companyId = companyId;
    this.brandId = brandId;
    this.existingBrandLeadId = existingBrandLeadId;
  }
}

/** Thrown on any attempt to mutate or remove an existing event. */
export class AppendOnlyViolationError extends Error {
  constructor(operation: string) {
    super(
      `${operation} is not permitted on the event log. The event log is ` +
        `append-only — correct a mistake by appending a CORRECTION event.`,
    );
    this.name = "AppendOnlyViolationError";
  }
}

/** Thrown when a referenced entity does not exist. */
export class EntityNotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} not found: ${id}`);
    this.name = "EntityNotFoundError";
  }
}

// ---------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------

export interface CompanyRepository {
  insert(company: Company): Company;
  findById(id: CompanyId): Company | null;
  /** Lookup by the deterministic dedupe key. */
  findByIdentityKey(identityKey: string): Company | null;
  list(): readonly Company[];
  count(): number;
}

export interface ContactRepository {
  insert(contact: Contact): Contact;
  findById(id: ContactId): Contact | null;
  findByNormalizedEmail(normalizedEmail: string): Contact | null;
  listByCompany(companyId: CompanyId): readonly Contact[];
  list(): readonly Contact[];
  count(): number;
}

export interface BrandLeadRepository {
  /** @throws DuplicateBrandLeadError when (companyId, brandId) already exists. */
  insert(brandLead: BrandLead): BrandLead;
  findById(id: BrandLeadId): BrandLead | null;
  findByCompanyAndBrand(companyId: CompanyId, brandId: BrandId): BrandLead | null;
  listByBrand(brandId: BrandId): readonly BrandLead[];
  listByCompany(companyId: CompanyId): readonly BrandLead[];
  list(): readonly BrandLead[];
  count(): number;
  /**
   * Brand leads that satisfy the `availableLead` rule.
   * Derived on read — never a stored flag. See domain/rules/available-lead.ts.
   */
  listAvailable(brandId?: BrandId): readonly BrandLead[];
}

export interface SentMessageRepository {
  insert(message: SentMessage): SentMessage;
  findById(id: SentMessageId): SentMessage | null;
  findByMessageId(messageId: string): SentMessage | null;
  listByBrandLead(brandLeadId: BrandLeadId): readonly SentMessage[];
  list(): readonly SentMessage[];
}

export interface InboundMessageRepository {
  insert(message: InboundMessage): InboundMessage;
  findByMessageId(messageId: string): InboundMessage | null;
  list(): readonly InboundMessage[];
}

export interface MailboxRepository {
  insert(mailbox: Mailbox): Mailbox;
  listByBrand(brandId: BrandId): readonly Mailbox[];
  list(): readonly Mailbox[];
}

export interface CampaignRepository {
  insert(campaign: Campaign): Campaign;
  listByBrand(brandId: BrandId): readonly Campaign[];
  list(): readonly Campaign[];
}

/**
 * Append-only event store.
 *
 * There is intentionally NO `update` and NO `delete` on this interface — the
 * restriction is expressed in the type system, not only in documentation.
 */
export interface LeadEventRepository {
  append(event: LeadEvent): LeadEvent;
  /** Idempotent append: a repeated idempotencyKey returns the existing event. */
  appendIfAbsent(event: LeadEvent): { event: LeadEvent; inserted: boolean };
  listByBrandLead(brandLeadId: BrandLeadId): readonly LeadEvent[];
  listByBrand(brandId: BrandId): readonly LeadEvent[];
  listByType(type: LeadEventType, brandId?: BrandId): readonly LeadEvent[];
  list(): readonly LeadEvent[];
  /**
   * Number of DISTINCT brand leads that have at least one event of this type.
   * Counting leads, not events, is what the business means by "how many
   * replied" — five replies from one lead is still one lead that replied.
   */
  countDistinctBrandLeadsByType(type: LeadEventType, brandId?: BrandId): number;
}

/** Everything the metric and transformation services need. */
export interface UnitOfWork {
  readonly companies: CompanyRepository;
  readonly contacts: ContactRepository;
  readonly brandLeads: BrandLeadRepository;
  readonly sentMessages: SentMessageRepository;
  readonly inboundMessages: InboundMessageRepository;
  readonly mailboxes: MailboxRepository;
  readonly campaigns: CampaignRepository;
  readonly events: LeadEventRepository;
}
