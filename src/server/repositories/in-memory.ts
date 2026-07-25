/**
 * In-memory reference implementation of the repository contracts.
 *
 * Its job is to make the business constraints executable and testable before a
 * database exists:
 *   - unique (companyId, brandId) on brand leads,
 *   - append-only event log (no update, no delete, idempotent append),
 *   - `availableLead` derived from data, never from a stored flag.
 *
 * A future SQL adapter must uphold exactly these guarantees; the DDL in
 * `src/server/db/schema.sql` encodes them as constraints and triggers.
 *
 * NOT a cache and NOT a source of truth for production data — Phase 1 performs
 * no persistence of production data at all.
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
  ImportRun,
  ImportRunCounts,
  ImportRunId,
  ImportRunStatus,
  InboundMessage,
  LeadEvent,
  LeadEventType,
  Mailbox,
  SentMessage,
  SentMessageId,
  SheetSourceRow,
} from "@/server/domain";
import { evaluateAvailability } from "@/server/domain";
import {
  AppendOnlyViolationError,
  DuplicateBrandLeadError,
  EntityNotFoundError,
  type BrandLeadRepository,
  type CampaignRepository,
  type CompanyRepository,
  type ContactRepository,
  type ImportRunRepository,
  type InboundMessageRepository,
  type LeadEventRepository,
  type MailboxRepository,
  type SentMessageRepository,
  type SheetSourceRowRepository,
  type UnitOfWork,
} from "@/server/repositories/types";

function companyBrandKey(companyId: CompanyId, brandId: BrandId): string {
  return `${companyId}::${brandId}`;
}

class InMemoryCompanyRepository implements CompanyRepository {
  private readonly byId = new Map<CompanyId, Company>();
  private readonly byIdentityKey = new Map<string, CompanyId>();

  insert(company: Company): Company {
    this.byId.set(company.id, company);
    if (company.identityKey && !this.byIdentityKey.has(company.identityKey)) {
      this.byIdentityKey.set(company.identityKey, company.id);
    }
    return company;
  }
  findById(id: CompanyId): Company | null {
    return this.byId.get(id) ?? null;
  }
  findByIdentityKey(identityKey: string): Company | null {
    const id = this.byIdentityKey.get(identityKey);
    return id ? this.byId.get(id) ?? null : null;
  }
  list(): readonly Company[] {
    return [...this.byId.values()];
  }
  count(): number {
    return this.byId.size;
  }
}

class InMemoryContactRepository implements ContactRepository {
  private readonly byId = new Map<ContactId, Contact>();
  private readonly byEmail = new Map<string, ContactId>();

  insert(contact: Contact): Contact {
    this.byId.set(contact.id, contact);
    if (contact.normalizedEmail && !this.byEmail.has(contact.normalizedEmail)) {
      this.byEmail.set(contact.normalizedEmail, contact.id);
    }
    return contact;
  }
  findById(id: ContactId): Contact | null {
    return this.byId.get(id) ?? null;
  }
  findByNormalizedEmail(normalizedEmail: string): Contact | null {
    const id = this.byEmail.get(normalizedEmail);
    return id ? this.byId.get(id) ?? null : null;
  }
  listByCompany(companyId: CompanyId): readonly Contact[] {
    return [...this.byId.values()].filter((c) => c.companyId === companyId);
  }
  list(): readonly Contact[] {
    return [...this.byId.values()];
  }
  count(): number {
    return this.byId.size;
  }
}

class InMemoryBrandLeadRepository implements BrandLeadRepository {
  private readonly byId = new Map<BrandLeadId, BrandLead>();
  private readonly byCompanyBrand = new Map<string, BrandLeadId>();

  constructor(private readonly sentMessages: SentMessageRepository) {}

  insert(brandLead: BrandLead): BrandLead {
    const key = companyBrandKey(brandLead.companyId, brandLead.brandId);
    const existing = this.byCompanyBrand.get(key);
    if (existing) {
      throw new DuplicateBrandLeadError(
        brandLead.companyId,
        brandLead.brandId,
        existing,
      );
    }
    this.byId.set(brandLead.id, brandLead);
    this.byCompanyBrand.set(key, brandLead.id);
    return brandLead;
  }
  findById(id: BrandLeadId): BrandLead | null {
    return this.byId.get(id) ?? null;
  }
  findByCompanyAndBrand(companyId: CompanyId, brandId: BrandId): BrandLead | null {
    const id = this.byCompanyBrand.get(companyBrandKey(companyId, brandId));
    return id ? this.byId.get(id) ?? null : null;
  }
  listByBrand(brandId: BrandId): readonly BrandLead[] {
    return [...this.byId.values()].filter((l) => l.brandId === brandId);
  }
  listByCompany(companyId: CompanyId): readonly BrandLead[] {
    return [...this.byId.values()].filter((l) => l.companyId === companyId);
  }
  list(): readonly BrandLead[] {
    return [...this.byId.values()];
  }
  count(): number {
    return this.byId.size;
  }

  listAvailable(brandId?: BrandId): readonly BrandLead[] {
    const scope = brandId ? this.listByBrand(brandId) : this.list();
    return scope.filter((lead) => {
      const hasFirstEmailSent = this.sentMessages
        .listByBrandLead(lead.id)
        .some((m) => m.sequenceStep === "FIRST");
      // `isDuplicate` is structurally false for a persisted lead: insert()
      // rejects a second (companyId, brandId). The flag stays in the rule so
      // the same predicate can also judge not-yet-persisted candidates.
      return evaluateAvailability({
        status: lead.status,
        hasFirstEmailSent,
        isDuplicate: false,
      }).isAvailable;
    });
  }
}

class InMemorySentMessageRepository implements SentMessageRepository {
  private readonly byId = new Map<SentMessageId, SentMessage>();
  private readonly byMessageId = new Map<string, SentMessageId>();

  insert(message: SentMessage): SentMessage {
    this.byId.set(message.id, message);
    if (!this.byMessageId.has(message.messageId)) {
      this.byMessageId.set(message.messageId, message.id);
    }
    return message;
  }
  findById(id: SentMessageId): SentMessage | null {
    return this.byId.get(id) ?? null;
  }
  findByMessageId(messageId: string): SentMessage | null {
    const id = this.byMessageId.get(messageId);
    return id ? this.byId.get(id) ?? null : null;
  }
  listByBrandLead(brandLeadId: BrandLeadId): readonly SentMessage[] {
    return [...this.byId.values()].filter((m) => m.brandLeadId === brandLeadId);
  }
  list(): readonly SentMessage[] {
    return [...this.byId.values()];
  }
}

class InMemoryInboundMessageRepository implements InboundMessageRepository {
  private readonly byId = new Map<string, InboundMessage>();
  private readonly byMessageId = new Map<string, string>();

  insert(message: InboundMessage): InboundMessage {
    this.byId.set(message.id, message);
    if (!this.byMessageId.has(message.messageId)) {
      this.byMessageId.set(message.messageId, message.id);
    }
    return message;
  }
  findByMessageId(messageId: string): InboundMessage | null {
    const id = this.byMessageId.get(messageId);
    return id ? this.byId.get(id) ?? null : null;
  }
  list(): readonly InboundMessage[] {
    return [...this.byId.values()];
  }
}

class InMemoryMailboxRepository implements MailboxRepository {
  private readonly items: Mailbox[] = [];
  insert(mailbox: Mailbox): Mailbox {
    this.items.push(mailbox);
    return mailbox;
  }
  listByBrand(brandId: BrandId): readonly Mailbox[] {
    return this.items.filter((m) => m.brandId === brandId);
  }
  list(): readonly Mailbox[] {
    return [...this.items];
  }
}

class InMemoryCampaignRepository implements CampaignRepository {
  private readonly items: Campaign[] = [];
  insert(campaign: Campaign): Campaign {
    this.items.push(campaign);
    return campaign;
  }
  listByBrand(brandId: BrandId): readonly Campaign[] {
    return this.items.filter((c) => c.brandId === brandId);
  }
  list(): readonly Campaign[] {
    return [...this.items];
  }
}

/**
 * Append-only event log.
 *
 * `events` is private and every read returns a copy, so a caller cannot reach
 * in and mutate history. There is no update or delete method at all.
 */
class InMemoryLeadEventRepository implements LeadEventRepository {
  private readonly events: LeadEvent[] = [];
  private readonly byIdempotencyKey = new Map<string, LeadEvent>();
  private readonly seenIds = new Set<string>();

  append(event: LeadEvent): LeadEvent {
    if (this.seenIds.has(event.id)) {
      throw new AppendOnlyViolationError(`Re-appending event id ${event.id}`);
    }
    if (event.idempotencyKey && this.byIdempotencyKey.has(event.idempotencyKey)) {
      throw new AppendOnlyViolationError(
        `Appending a duplicate idempotencyKey ${event.idempotencyKey}`,
      );
    }
    // Frozen so an accidental mutation fails loudly instead of rewriting history.
    const stored = Object.freeze({ ...event });
    this.events.push(stored);
    this.seenIds.add(stored.id);
    if (stored.idempotencyKey) {
      this.byIdempotencyKey.set(stored.idempotencyKey, stored);
    }
    return stored;
  }

  appendIfAbsent(event: LeadEvent): { event: LeadEvent; inserted: boolean } {
    if (event.idempotencyKey) {
      const existing = this.byIdempotencyKey.get(event.idempotencyKey);
      if (existing) return { event: existing, inserted: false };
    }
    return { event: this.append(event), inserted: true };
  }

  listByBrandLead(brandLeadId: BrandLeadId): readonly LeadEvent[] {
    return this.events.filter((e) => e.brandLeadId === brandLeadId);
  }
  listByBrand(brandId: BrandId): readonly LeadEvent[] {
    return this.events.filter((e) => e.brandId === brandId);
  }
  listByType(type: LeadEventType, brandId?: BrandId): readonly LeadEvent[] {
    return this.events.filter(
      (e) => e.type === type && (brandId === undefined || e.brandId === brandId),
    );
  }
  list(): readonly LeadEvent[] {
    return [...this.events];
  }
  countDistinctBrandLeadsByType(type: LeadEventType, brandId?: BrandId): number {
    const ids = new Set<BrandLeadId>();
    for (const event of this.events) {
      if (event.type !== type) continue;
      if (brandId !== undefined && event.brandId !== brandId) continue;
      ids.add(event.brandLeadId);
    }
    return ids.size;
  }
}

/**
 * Import runs. A run is created RUNNING and reaches exactly one terminal state.
 * `latestCompleted()` orders by `completedAt`, falling back to insertion order
 * for identical timestamps, so the default snapshot is deterministic.
 */
class InMemoryImportRunRepository implements ImportRunRepository {
  private readonly byId = new Map<ImportRunId, ImportRun>();
  private readonly order: ImportRunId[] = [];

  start(run: Omit<ImportRun, "status" | "completedAt" | "error">): ImportRun {
    if (this.byId.has(run.id)) {
      throw new Error(`Import run ${run.id} already exists`);
    }
    const started: ImportRun = {
      ...run,
      status: "RUNNING",
      completedAt: null,
      error: null,
    };
    this.byId.set(started.id, started);
    this.order.push(started.id);
    return started;
  }

  private terminal(
    id: ImportRunId,
    status: Exclude<ImportRunStatus, "RUNNING">,
    completedAt: string,
    counts: ImportRunCounts,
    error: string | null,
  ): ImportRun {
    const run = this.byId.get(id);
    if (!run) throw new EntityNotFoundError("ImportRun", id);
    if (run.status !== "RUNNING") {
      throw new Error(
        `Import run ${id} is already ${run.status}; a finished run cannot be rewritten.`,
      );
    }
    const next: ImportRun = { ...run, status, completedAt, counts, error };
    this.byId.set(id, next);
    return next;
  }

  complete(id: ImportRunId, counts: ImportRunCounts, completedAt: string): ImportRun {
    return this.terminal(id, "COMPLETED", completedAt, counts, null);
  }

  fail(id: ImportRunId, error: string, completedAt: string): ImportRun {
    const run = this.byId.get(id);
    if (!run) throw new EntityNotFoundError("ImportRun", id);
    return this.terminal(id, "FAILED", completedAt, run.counts, error);
  }

  findById(id: ImportRunId): ImportRun | null {
    return this.byId.get(id) ?? null;
  }

  latestCompleted(): ImportRun | null {
    let best: ImportRun | null = null;
    for (const id of this.order) {
      const run = this.byId.get(id);
      if (!run || run.status !== "COMPLETED") continue;
      if (!best) {
        best = run;
        continue;
      }
      const a = run.completedAt ?? "";
      const b = best.completedAt ?? "";
      // >= keeps the later insertion when timestamps are equal.
      if (a >= b) best = run;
    }
    return best;
  }

  listByStatus(status: ImportRunStatus): readonly ImportRun[] {
    return this.order
      .map((id) => this.byId.get(id))
      .filter((run): run is ImportRun => run !== undefined && run.status === status);
  }

  list(): readonly ImportRun[] {
    return this.order
      .map((id) => this.byId.get(id))
      .filter((run): run is ImportRun => run !== undefined);
  }
}

/** Source rows, indexed by import run so a metric can never span two reads. */
class InMemorySheetSourceRowRepository implements SheetSourceRowRepository {
  private readonly byRun = new Map<ImportRunId, SheetSourceRow[]>();

  insert(row: SheetSourceRow): SheetSourceRow {
    const bucket = this.byRun.get(row.importRunId) ?? [];
    bucket.push(row);
    this.byRun.set(row.importRunId, bucket);
    return row;
  }

  insertMany(rows: readonly SheetSourceRow[]): number {
    for (const row of rows) this.insert(row);
    return rows.length;
  }

  listByImportRun(importRunId: ImportRunId): readonly SheetSourceRow[] {
    return [...(this.byRun.get(importRunId) ?? [])];
  }

  countByImportRun(importRunId: ImportRunId): number {
    return this.byRun.get(importRunId)?.length ?? 0;
  }
}

export function createInMemoryUnitOfWork(): UnitOfWork {
  const sentMessages = new InMemorySentMessageRepository();
  return {
    companies: new InMemoryCompanyRepository(),
    contacts: new InMemoryContactRepository(),
    brandLeads: new InMemoryBrandLeadRepository(sentMessages),
    sentMessages,
    inboundMessages: new InMemoryInboundMessageRepository(),
    mailboxes: new InMemoryMailboxRepository(),
    campaigns: new InMemoryCampaignRepository(),
    events: new InMemoryLeadEventRepository(),
    importRuns: new InMemoryImportRunRepository(),
    sourceRows: new InMemorySheetSourceRowRepository(),
  };
}
