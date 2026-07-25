import { describe, expect, it } from "vitest";

import type { BrandLead, Company, LeadEvent, LeadEventType } from "@/server/domain";
import {
  BRAND_BENCHMARKS,
  compareToBenchmark,
  SHEET_BENCHMARKS,
  TOTAL_BENCHMARK,
} from "@/server/metrics/benchmark";
import { computeDomainMetrics } from "@/server/metrics/domain-metrics";
import { computeLegacyRowMetrics } from "@/server/metrics/legacy-row-metrics";
import { buildDashboardMetricsReport } from "@/server/metrics/service";
import { createInMemoryUnitOfWork } from "@/server/repositories/in-memory";
import type { SheetsReadOnlyTransport } from "@/server/sheets/read-only-client";
import { transformSheets } from "@/server/transform/pipeline";
import {
  MIKESKA_SHEET_NAME,
  RICHTR_SHEET_NAME,
  standardSheetInputs,
} from "../fixtures/legacy-sheets";

const TS = { createdAt: "2026-07-26T00:00:00.000Z", updatedAt: "2026-07-26T00:00:00.000Z" };
const transform = transformSheets(standardSheetInputs());

describe("legacy row metrics", () => {
  const report = computeLegacyRowMetrics(transform);

  it("counts the Effitex fixture sheet by the legacy definitions", () => {
    const sheet = report.perSheet.find((s) => s.sheetName === MIKESKA_SHEET_NAME);
    expect(sheet?.metrics).toMatchObject({
      sourceRows: 9,
      rawLeadRows: 8,
      contactedRows: 3,
      uncontactedRows: 5,
      repliedRows: 2,
      invalidRows: 1,
      blockedRows: 0,
      duplicateRows: 1,
      availableRows: 4,
      recordedClients: 0,
    });
  });

  it("counts the Replion fixture sheet", () => {
    const sheet = report.perSheet.find((s) => s.sheetName === RICHTR_SHEET_NAME);
    expect(sheet?.metrics).toMatchObject({
      sourceRows: 2,
      rawLeadRows: 2,
      contactedRows: 1,
      uncontactedRows: 1,
      repliedRows: 1,
      availableRows: 1,
      duplicateRows: 0,
    });
  });

  it("aggregates per brand and in total", () => {
    expect(report.perBrand.effitex.rawLeadRows).toBe(8);
    expect(report.perBrand.replion.rawLeadRows).toBe(2);
    expect(report.total).toMatchObject({
      sourceRows: 11,
      rawLeadRows: 10,
      contactedRows: 4,
      uncontactedRows: 6,
      repliedRows: 3,
      invalidRows: 1,
      blockedRows: 0,
      duplicateRows: 1,
      availableRows: 5,
    });
  });

  it("keeps the funnel internally consistent", () => {
    const t = report.total;
    expect(t.uncontactedRows).toBe(t.rawLeadRows - t.contactedRows);
    expect(t.availableRows).toBe(t.uncontactedRows - t.invalidRows - t.blockedRows);
  });

  it("stamps the import run the figures came from", () => {
    expect(report.importRunId).toBe(transform.importRunId);
  });

  it("reports an explicit zero for brands with no sheet, not a missing key", () => {
    expect(report.perBrand.eniq.rawLeadRows).toBe(0);
    expect(report.perBrand.speekly.rawLeadRows).toBe(0);
  });

  it("never infers a client from a reply or a meeting", () => {
    expect(report.total.recordedClients).toBe(0);
    expect(report.perBrand.effitex.recordedClients).toBe(0);
  });

  it("surfaces validation warnings instead of hiding them", () => {
    expect(report.total.validationWarningCount).toBeGreaterThan(0);
  });
});

describe("domain metrics", () => {
  it("separates row counts from account counts", () => {
    const metrics = computeDomainMetrics({ transform });
    const legacy = computeLegacyRowMetrics(transform);
    expect(legacy.total.rawLeadRows).toBe(10);
    // 10 rows, but 8 outreach targets and 9 opportunities.
    expect(metrics.uniqueCompanies).toBe(8);
    expect(metrics.brandLeads).toBe(9);
    expect(metrics.uniqueContacts).toBe(8);
    expect(metrics.duplicateBrandLeadRows).toBe(1);
  });

  it("reports organisations alongside accounts, without merging them", () => {
    const metrics = computeDomainMetrics({ transform });
    // decathlon.cz carries two accounts, so accounts > organisation domains.
    expect(metrics.uniqueOrganizationDomains).toBe(6);
    expect(metrics.uniqueCompanies).toBeGreaterThan(metrics.uniqueOrganizationDomains);
  });

  it("applies the availableLead rule, which is stricter than the row rule", () => {
    const metrics = computeDomainMetrics({ transform });
    const legacy = computeLegacyRowMetrics(transform);
    // The row rule counts the duplicate row as available; the domain rule does not.
    expect(legacy.total.availableRows).toBe(5);
    expect(metrics.availableBrandLeads).toBe(4);
  });

  it("counts an account once overall but once per brand", () => {
    const total = computeDomainMetrics({ transform });
    const effitex = computeDomainMetrics({ transform, brandId: "effitex" });
    const replion = computeDomainMetrics({ transform, brandId: "replion" });
    expect(total.uniqueCompanies).toBe(8);
    // Decathlon is counted by both brands, so the per-brand sum is one higher.
    expect(effitex.uniqueCompanies + replion.uniqueCompanies).toBe(9);
    expect(effitex.brandLeads).toBe(7);
    expect(replion.brandLeads).toBe(2);
  });

  it("reports NOT_RECORDED, never zero, when no events exist", () => {
    const metrics = computeDomainMetrics({ transform, work: null });
    for (const metric of [
      metrics.replied,
      metrics.interested,
      metrics.meetingBooked,
      metrics.meetingHeld,
      metrics.clientWon,
      metrics.clientLost,
    ]) {
      expect(metric.status).toBe("NOT_RECORDED");
      expect(metric.value).toBeNull();
      if (metric.status === "NOT_RECORDED") expect(metric.reason).toBeTruthy();
    }
  });

  it("explains that replied needs header-matched inbound mail", () => {
    const metrics = computeDomainMetrics({ transform, work: null });
    if (metrics.replied.status !== "NOT_RECORDED") throw new Error("expected NOT_RECORDED");
    expect(metrics.replied.reason).toContain("In-Reply-To");
  });

  it("counts events once they are actually recorded", () => {
    const work = createInMemoryUnitOfWork();
    const company: Company = {
      id: "c-1",
      displayName: "Alza",
      normalizedName: "alza",
      website: null,
      primaryDomain: "alza.cz",
      organizationDomain: "alza.cz",
      identityKey: "acct:alza.cz|alza",
      origin: "LEGACY_SHEETS",
      timestamps: TS,
    };
    const lead: BrandLead = {
      id: "bl-1",
      companyId: "c-1",
      brandId: "effitex",
      ownerId: "mikeska",
      status: "CONTACTED",
      primaryContactId: null,
      source: "test",
      timestamps: TS,
    };
    work.companies.insert(company);
    work.brandLeads.insert(lead);

    const event = (id: string, type: LeadEventType): LeadEvent => ({
      id,
      brandId: "effitex",
      brandLeadId: "bl-1",
      companyId: "c-1",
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
    });

    work.events.append(event("ev-1", "REPLIED"));
    work.events.append(event("ev-2", "MEETING_BOOKED"));

    const metrics = computeDomainMetrics({ transform, work, brandId: "effitex" });
    expect(metrics.replied).toEqual({ status: "COUNTED", value: 1 });
    expect(metrics.meetingBooked).toEqual({ status: "COUNTED", value: 1 });
    // A booked meeting is still not a won client.
    expect(metrics.clientWon.status).toBe("NOT_RECORDED");
    expect(metrics.interested.status).toBe("NOT_RECORDED");
  });
});

describe("benchmark comparison", () => {
  it("keeps the supplied sample internally consistent", () => {
    const effitexSheets = SHEET_BENCHMARKS.filter((s) => s.brandId === "effitex");
    const sum = (key: "leadRows" | "contactedRows" | "repliedRows") =>
      effitexSheets.reduce((acc, s) => acc + s[key], 0);
    expect(sum("leadRows")).toBe(BRAND_BENCHMARKS.effitex.leadRows);
    expect(sum("contactedRows")).toBe(BRAND_BENCHMARKS.effitex.contactedRows);
    expect(sum("repliedRows")).toBe(BRAND_BENCHMARKS.effitex.repliedRows);
    expect(
      BRAND_BENCHMARKS.effitex.leadRows + BRAND_BENCHMARKS.replion.leadRows,
    ).toBe(TOTAL_BENCHMARK.leadRows);
  });

  it("records zero clients across every brand", () => {
    for (const brand of ["effitex", "replion", "eniq", "speekly"] as const) {
      expect(BRAND_BENCHMARKS[brand].recordedClients).toBe(0);
    }
  });

  it("computes a signed delta", () => {
    const comparison = compareToBenchmark("test", BRAND_BENCHMARKS.replion, {
      leadRows: 98,
      contactedRows: 15,
      repliedRows: 5,
      availableRows: null,
    });
    expect(comparison.leadRows).toMatchObject({ benchmark: 100, actual: 98, delta: -2, matches: false });
    expect(comparison.contactedRows).toMatchObject({ delta: 0, matches: true });
    expect(comparison.repliedRows).toMatchObject({ delta: 1, matches: false });
  });

  it("says 'unknown' rather than 'match' when the source could not be read", () => {
    const comparison = compareToBenchmark("test", BRAND_BENCHMARKS.effitex, {
      leadRows: null,
      contactedRows: null,
      repliedRows: null,
      availableRows: null,
    });
    expect(comparison.leadRows.matches).toBeNull();
    expect(comparison.leadRows.delta).toBeNull();
  });

  it("asserts nothing about the disputed availability figure", () => {
    const comparison = compareToBenchmark("test", BRAND_BENCHMARKS.effitex, {
      leadRows: 2247,
      contactedRows: 211,
      repliedRows: 22,
      availableRows: 2036,
    });
    expect(comparison.availableRows.benchmark).toBeNull();
    expect(comparison.availableRows.matches).toBeNull();
  });
});

describe("dashboard report service", () => {
  /** Transport that behaves as if credentials were absent. */
  const unavailableTransport: SheetsReadOnlyTransport = {
    getSpreadsheetMetadata: async () => ({
      ok: false,
      error: { kind: "MISSING_CREDENTIALS", detail: "not configured in tests" },
    }),
    getSheetValues: async () => ({
      ok: false,
      error: { kind: "MISSING_CREDENTIALS", detail: "not configured in tests" },
    }),
  };

  it("returns no numbers at all when the source cannot be read", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => "2026-07-26T00:00:00.000Z",
    });
    expect(report.legacyRowMetrics).toBeNull();
    expect(report.domainMetricsTotal).toBeNull();
    expect(report.totalBenchmark.leadRows.actual).toBeNull();
    expect(report.totalBenchmark.leadRows.matches).toBeNull();
    expect(report.warnings.join(" ")).toContain("could not be read");
  });

  it("lists all four brands even when three have no data", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => "2026-07-26T00:00:00.000Z",
    });
    expect(report.brands.map((b) => b.brandId)).toEqual([
      "effitex",
      "replion",
      "eniq",
      "speekly",
    ]);
    expect(report.brands.find((b) => b.brandId === "eniq")?.hasLeadSheet).toBe(false);
    expect(report.brands.find((b) => b.brandId === "effitex")?.hasLeadSheet).toBe(true);
  });

  it("computes the report from injected fixtures without any network access", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      sheetInputs: standardSheetInputs(),
      now: () => "2026-07-26T00:00:00.000Z",
    });
    expect(report.legacyRowMetrics?.total.rawLeadRows).toBe(10);
    expect(report.domainMetricsTotal?.uniqueCompanies).toBe(8);
    expect(report.dedupe.uniqueNormalizedEmails).toBe(8);
    expect(report.dedupe.duplicateRowCount).toBe(1);
    expect(report.dedupe.reviewItemCount).toBe(2);
  });

  it("exposes the availability funnel per brand and in total", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      sheetInputs: standardSheetInputs(),
      now: () => "2026-07-26T00:00:00.000Z",
    });
    expect(report.availabilityTotal).toMatchObject({
      rawLeadRows: 10,
      contactedRows: 4,
      uncontactedRows: 6,
      invalidRows: 1,
      blockedRows: 0,
      duplicateRows: 1,
      availableRows: 5,
      availableBrandLeads: 4,
    });
    const effitex = report.brands.find((b) => b.brandId === "effitex");
    expect(effitex?.availability?.rawLeadRows).toBe(8);
    expect(effitex?.availability?.availableBrandLeads).toBe(3);
  });

  it("never serialises a secret value", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      sheetInputs: standardSheetInputs(),
      now: () => "2026-07-26T00:00:00.000Z",
    });
    const serialised = JSON.stringify(report);
    expect(serialised).not.toContain("PRIVATE KEY");
    expect(serialised).not.toContain("BEGIN RSA");
    for (const entry of report.mailboxes.entries) {
      for (const name of entry.missingEnv) {
        expect(name).toMatch(/^MAILBOX_[A-Z]+_(ADDRESS|PASSWORD)$/);
      }
    }
  });

  it("reports mailbox configuration as missing rather than inventing addresses", async () => {
    const report = await buildDashboardMetricsReport({
      transport: unavailableTransport,
      now: () => "2026-07-26T00:00:00.000Z",
    });
    expect(report.mailboxes.configuredCount).toBe(0);
    expect(report.mailboxes.entries.every((e) => e.mailbox === null)).toBe(true);
    expect(report.mailboxes.brandsWithoutMailbox).toEqual([
      "effitex",
      "replion",
      "eniq",
      "speekly",
    ]);
  });
});
