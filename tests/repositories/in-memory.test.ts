import { beforeEach, describe, expect, it } from "vitest";

import type { BrandId, BrandLead, Company, LeadEvent, LeadEventType, SentMessage } from "@/server/domain";
import { createInMemoryUnitOfWork } from "@/server/repositories/in-memory";
import {
  AppendOnlyViolationError,
  DuplicateBrandLeadError,
  type UnitOfWork,
} from "@/server/repositories/types";

const TS = { createdAt: "2026-07-26T00:00:00.000Z", updatedAt: "2026-07-26T00:00:00.000Z" };

function company(id: string, name = id): Company {
  return {
    id,
    displayName: name,
    normalizedName: name.toLowerCase(),
    website: null,
    primaryDomain: `${name.toLowerCase()}.cz`,
    organizationDomain: `${name.toLowerCase()}.cz`,
    identityKey: `acct:${name.toLowerCase()}.cz|${name.toLowerCase()}`,
    origin: "LEGACY_SHEETS",
    timestamps: TS,
  };
}

function brandLead(
  id: string,
  companyId: string,
  brandId: BrandId,
  status: BrandLead["status"] = "NEW",
): BrandLead {
  return {
    id,
    companyId,
    brandId,
    ownerId: "mikeska",
    status,
    primaryContactId: null,
    source: "test",
    timestamps: TS,
  };
}

function sentMessage(id: string, brandLeadId: string, step: SentMessage["sequenceStep"]): SentMessage {
  return {
    id,
    brandId: "effitex",
    brandLeadId,
    contactId: null,
    campaignId: null,
    mailboxId: "mailbox-effitex-mikeska",
    messageId: `${id}@apex.local`,
    subject: "Nabídka",
    sequenceStep: step,
    sentAt: "2026-07-20T10:00:00.000Z",
    deliveryStatus: "SENT",
  };
}

function event(
  id: string,
  brandLeadId: string,
  type: LeadEventType,
  overrides: Partial<LeadEvent> = {},
): LeadEvent {
  return {
    id,
    brandId: "effitex",
    brandLeadId,
    companyId: null,
    contactId: null,
    sentMessageId: null,
    inboundMessageId: null,
    type,
    occurredAt: "2026-07-21T09:00:00.000Z",
    recordedAt: "2026-07-26T00:00:00.000Z",
    source: "MANUAL",
    actor: "mikeska",
    metadata: {},
    idempotencyKey: null,
    correctsEventId: null,
    ...overrides,
  };
}

describe("brand lead uniqueness", () => {
  let work: UnitOfWork;
  beforeEach(() => {
    work = createInMemoryUnitOfWork();
    work.companies.insert(company("c-decathlon", "Decathlon"));
  });

  it("rejects a second lead for the same company AND brand", () => {
    work.brandLeads.insert(brandLead("bl-1", "c-decathlon", "effitex"));
    expect(() => work.brandLeads.insert(brandLead("bl-2", "c-decathlon", "effitex"))).toThrow(
      DuplicateBrandLeadError,
    );
    expect(work.brandLeads.count()).toBe(1);
  });

  it("allows the SAME company to have a lead for several brands", () => {
    work.brandLeads.insert(brandLead("bl-eff", "c-decathlon", "effitex"));
    work.brandLeads.insert(brandLead("bl-rep", "c-decathlon", "replion"));
    work.brandLeads.insert(brandLead("bl-eniq", "c-decathlon", "eniq"));

    // One company, three opportunities.
    expect(work.companies.count()).toBe(1);
    expect(work.brandLeads.listByCompany("c-decathlon")).toHaveLength(3);
    expect(work.brandLeads.listByBrand("effitex")).toHaveLength(1);
    expect(work.brandLeads.listByBrand("replion")).toHaveLength(1);
  });

  it("finds a lead by the company + brand pair", () => {
    work.brandLeads.insert(brandLead("bl-eff", "c-decathlon", "effitex"));
    expect(work.brandLeads.findByCompanyAndBrand("c-decathlon", "effitex")?.id).toBe("bl-eff");
    expect(work.brandLeads.findByCompanyAndBrand("c-decathlon", "speekly")).toBeNull();
  });
});

describe("availableLead through the repository", () => {
  let work: UnitOfWork;
  beforeEach(() => {
    work = createInMemoryUnitOfWork();
    work.companies.insert(company("c-1", "Alza"));
    work.companies.insert(company("c-2", "Mironet"));
    work.companies.insert(company("c-3", "Bauhaus"));
  });

  it("counts an untouched lead as available", () => {
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(1);
  });

  it("removes a lead from the available pool once a FIRST message exists", () => {
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex"));
    work.sentMessages.insert(sentMessage("sm-1", "bl-1", "FIRST"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(0);
  });

  it("keeps a lead available when only a follow-up exists without a first send", () => {
    // Data oddity, but the rule is specifically about the FIRST e-mail.
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex"));
    work.sentMessages.insert(sentMessage("sm-1", "bl-1", "SECOND"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(1);
  });

  it("excludes disqualified statuses", () => {
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex", "INVALID_LEAD"));
    work.brandLeads.insert(brandLead("bl-2", "c-2", "effitex", "DO_NOT_SEND"));
    work.brandLeads.insert(brandLead("bl-3", "c-3", "effitex", "DO_NOT_CONTACT"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(0);
  });

  it("is derived on read, not stored — a new message changes the answer", () => {
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(1);
    work.sentMessages.insert(sentMessage("sm-1", "bl-1", "FIRST"));
    expect(work.brandLeads.listAvailable("effitex")).toHaveLength(0);
  });
});

describe("append-only event log", () => {
  let work: UnitOfWork;
  beforeEach(() => {
    work = createInMemoryUnitOfWork();
    work.companies.insert(company("c-1", "Alza"));
    work.brandLeads.insert(brandLead("bl-1", "c-1", "effitex"));
  });

  it("has no update or delete method at all", () => {
    const store = work.events as unknown as Record<string, unknown>;
    expect(store.update).toBeUndefined();
    expect(store.delete).toBeUndefined();
    expect(store.remove).toBeUndefined();
  });

  it("refuses to re-append the same event id", () => {
    work.events.append(event("ev-1", "bl-1", "REPLIED"));
    expect(() => work.events.append(event("ev-1", "bl-1", "REPLIED"))).toThrow(
      AppendOnlyViolationError,
    );
  });

  it("is idempotent on an idempotency key", () => {
    const first = work.events.appendIfAbsent(
      event("ev-1", "bl-1", "REPLIED", { idempotencyKey: "imap:msg-1" }),
    );
    const second = work.events.appendIfAbsent(
      event("ev-2", "bl-1", "REPLIED", { idempotencyKey: "imap:msg-1" }),
    );
    expect(first.inserted).toBe(true);
    expect(second.inserted).toBe(false);
    expect(work.events.list()).toHaveLength(1);
  });

  it("freezes stored events so history cannot be rewritten in place", () => {
    const stored = work.events.append(event("ev-1", "bl-1", "REPLIED"));
    expect(Object.isFrozen(stored)).toBe(true);
  });

  it("counts distinct leads, not events", () => {
    work.companies.insert(company("c-2", "Mironet"));
    work.brandLeads.insert(brandLead("bl-2", "c-2", "effitex"));
    work.events.append(event("ev-1", "bl-1", "REPLIED"));
    work.events.append(event("ev-2", "bl-1", "REPLIED")); // same lead replied twice
    work.events.append(event("ev-3", "bl-2", "REPLIED"));
    expect(work.events.countDistinctBrandLeadsByType("REPLIED")).toBe(2);
  });

  it("keeps meeting_booked strictly separate from client_won", () => {
    work.events.append(event("ev-1", "bl-1", "MEETING_BOOKED"));
    expect(work.events.countDistinctBrandLeadsByType("MEETING_BOOKED")).toBe(1);
    // A booked meeting is NOT a won client.
    expect(work.events.countDistinctBrandLeadsByType("CLIENT_WON")).toBe(0);
    expect(work.events.listByType("CLIENT_WON")).toHaveLength(0);
  });

  it("keeps replied, interested and meeting_booked as three separate facts", () => {
    work.events.append(event("ev-1", "bl-1", "REPLIED"));
    expect(work.events.countDistinctBrandLeadsByType("REPLIED")).toBe(1);
    expect(work.events.countDistinctBrandLeadsByType("INTERESTED")).toBe(0);
    expect(work.events.countDistinctBrandLeadsByType("MEETING_BOOKED")).toBe(0);
  });

  it("records a correction as a new event referencing the original", () => {
    const original = work.events.append(event("ev-1", "bl-1", "CLIENT_WON"));
    const correction = work.events.append(
      event("ev-2", "bl-1", "CORRECTION", { correctsEventId: original.id }),
    );
    expect(correction.correctsEventId).toBe("ev-1");
    // Both rows survive: history stays reconstructible.
    expect(work.events.list()).toHaveLength(2);
  });

  it("requires every event to carry a source", () => {
    const calendly = work.events.append(
      event("ev-1", "bl-1", "MEETING_BOOKED", { source: "CALENDLY" }),
    );
    const byPhone = work.events.append(
      event("ev-2", "bl-1", "MEETING_BOOKED", { source: "MANUAL" }),
    );
    // Calendly must never be the only possible origin of a booked meeting.
    expect(calendly.source).toBe("CALENDLY");
    expect(byPhone.source).toBe("MANUAL");
  });
});
