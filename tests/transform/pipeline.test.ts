import { describe, expect, it } from "vitest";

import { transformSheets } from "@/server/transform/pipeline";
import { deriveCompanyIdentity } from "@/server/transform/dedupe";
import { buildHeaderMap } from "@/server/sheets/header-map";
import {
  makeSheetInput,
  MIKESKA_SHEET_NAME,
  RICHTR_SHEET_NAME,
  standardSheetInputs,
} from "../fixtures/legacy-sheets";

describe("company identity derivation", () => {
  const base = { sheetName: "S", rowNumber: 2 };

  it("prefers the website domain", () => {
    const id = deriveCompanyIdentity({
      ...base,
      companyName: "Decathlon",
      email: "someone@gmail.com",
      website: "https://www.decathlon.cz/sport",
    });
    expect(id.signal).toBe("WEBSITE_DOMAIN");
    expect(id.key).toBe("domain:decathlon.cz");
  });

  it("falls back to a corporate e-mail domain", () => {
    const id = deriveCompanyIdentity({
      ...base,
      companyName: "Alza",
      email: "info@alza.cz",
      website: "",
    });
    expect(id.signal).toBe("EMAIL_DOMAIN");
    expect(id.key).toBe("domain:alza.cz");
  });

  it("never uses a free-provider domain as a company identity", () => {
    const id = deriveCompanyIdentity({
      ...base,
      companyName: "Pekárna Zdeněk",
      email: "zdenek@seznam.cz",
      website: "",
    });
    expect(id.signal).toBe("COMPANY_NAME");
    expect(id.key).toBe("name:pekarna zdenek");
  });

  it("strips legal suffixes and diacritics when normalizing a name", () => {
    const a = deriveCompanyIdentity({ ...base, companyName: "Nádrže s.r.o.", email: "", website: "" });
    const b = deriveCompanyIdentity({ ...base, companyName: "nadrze", email: "", website: "" });
    expect(a.key).toBe(b.key);
  });

  it("uses a per-row unique key when there is no signal at all", () => {
    const id = deriveCompanyIdentity({ ...base, companyName: "", email: "", website: "" });
    expect(id.signal).toBe("ROW_FALLBACK");
    expect(id.key).toBe("row:S#2");
  });
});

describe("transformSheets — integration over fixtures", () => {
  const output = transformSheets(standardSheetInputs());

  it("parses both sheets as usable", () => {
    expect(output.sheets).toHaveLength(2);
    expect(output.sheets.every((s) => s.usable)).toBe(true);
  });

  it("treats one company reached by two brands as ONE company", () => {
    // Decathlon appears in the Effitex sheet twice and in the Replion sheet once.
    const decathlon = output.companies.filter((c) => c.identityKey === "domain:decathlon.cz");
    expect(decathlon).toHaveLength(1);
    expect([...(decathlon[0]?.sourceSheets ?? [])].sort()).toEqual(
      [MIKESKA_SHEET_NAME, RICHTR_SHEET_NAME].sort(),
    );
  });

  it("creates a separate brand lead per brand for that company", () => {
    const leads = output.brandLeads.filter(
      (l) => l.companyIdentityKey === "domain:decathlon.cz" && !l.isDuplicate,
    );
    expect(leads.map((l) => l.brandId).sort()).toEqual(["effitex", "replion"]);
  });

  it("counts 7 unique companies and 8 non-duplicate brand leads", () => {
    expect(output.companies).toHaveLength(7);
    expect(output.brandLeads.filter((l) => !l.isDuplicate)).toHaveLength(8);
  });

  it("flags the repeated company x brand row as a duplicate", () => {
    expect(output.duplicateRowCount).toBe(1);
    const duplicate = output.brandLeads.find((l) => l.isDuplicate);
    expect(duplicate?.brandId).toBe("effitex");
    expect(duplicate?.companyIdentityKey).toBe("domain:decathlon.cz");
    expect(duplicate?.availability.blockers).toContain("DUPLICATE_COMPANY_BRAND");
  });

  it("does not duplicate a contact just because two brands work the company", () => {
    // Each distinct e-mail yields exactly one contact.
    expect(output.uniqueNormalizedEmails).toBe(8);
    expect(output.contacts).toHaveLength(8);
    const emails = output.contacts.map((c) => c.normalizedEmail);
    expect(new Set(emails).size).toBe(emails.length);
  });

  it("leaves unknown person fields null instead of inventing them", () => {
    for (const contact of output.contacts) {
      expect(contact.firstName).toBeNull();
      expect(contact.lastName).toBeNull();
      expect(contact.jobTitle).toBeNull();
    }
  });

  it("maps legacy statuses without promoting ANSWERED_* to REPLIED", () => {
    const replied = output.brandLeads.filter((l) => l.legacyAnsweredStatus !== null);
    expect(replied).toHaveLength(3);
    // The legacy flag is preserved, but no lead claims domain status REPLIED.
    expect(output.brandLeads.some((l) => l.status === "REPLIED")).toBe(false);
    expect(replied.every((l) => l.status === "CONTACTED")).toBe(true);
  });

  it("maps exclusions onto disqualifying statuses", () => {
    const statuses = output.brandLeads.map((l) => l.status);
    expect(statuses).toContain("INVALID_LEAD");
    expect(statuses).toContain("DO_NOT_SEND");
  });

  it("keeps lineage on every brand lead", () => {
    for (const lead of output.brandLeads) {
      expect(lead.lineage.sheetName).toBeTruthy();
      expect(lead.lineage.rowNumber).toBeGreaterThanOrEqual(2);
      expect(lead.lineage.brandId).toBe(lead.brandId);
      expect(lead.lineage.rawFingerprint).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it("marks a reply candidate as needing review, never as a fact", () => {
    const replyCandidates = output.eventCandidates.filter((e) => e.type === "REPLIED");
    expect(replyCandidates).toHaveLength(3);
    expect(replyCandidates.every((e) => e.confidence === "NEEDS_REVIEW")).toBe(true);
    expect(replyCandidates.every((e) => e.source === "SHEETS_IMPORT")).toBe(true);
  });

  it("marks contacted candidates as deterministic", () => {
    const contacted = output.eventCandidates.filter((e) => e.type === "CONTACTED");
    expect(contacted).toHaveLength(4);
    expect(contacted.every((e) => e.confidence === "DETERMINISTIC")).toBe(true);
  });

  it("asserts no timestamp it cannot verify", () => {
    expect(output.eventCandidates.every((e) => e.occurredAt === null)).toBe(true);
  });

  it("skips a sheet whose headers are unusable rather than guessing columns", () => {
    const broken = makeSheetInput({
      sheetName: "BROKEN SHEET",
      brandId: "effitex",
      ownerId: "mikeska",
      headerRow: ["Name", "Email"],
      rows: [["Alza", "info@alza.cz"]],
    });
    const result = transformSheets([broken]);
    expect(result.sheets[0]?.usable).toBe(false);
    expect(result.sheets[0]?.missingRequiredFields).toContain("firstEmailSent");
    expect(result.brandLeads).toHaveLength(0);
  });
});

describe("ambiguous deduplication", () => {
  const headerRow = ["Name", "Email", "First Email SENT?", "Lead Status"];

  function run(rows: string[][]) {
    return transformSheets([
      makeSheetInput({
        sheetName: "AMBIGUOUS",
        brandId: "effitex",
        ownerId: "mikeska",
        headerRow,
        rows,
      }),
    ]);
  }

  it("does NOT merge the same name under different domains", () => {
    const output = run([
      ["Acme", "info@acme.cz", "", ""],
      ["Acme", "info@acme.sk", "", ""],
    ]);
    // Two companies kept, and a review item raised — never a silent merge.
    expect(output.companies).toHaveLength(2);
    expect(output.dedupeReview.map((r) => r.reason)).toContain(
      "SAME_NAME_DIFFERENT_DOMAIN",
    );
  });

  it("does merge on a shared domain but records the differing names", () => {
    const output = run([
      ["Decathlon", "a@decathlon.cz", "", ""],
      ["Decathlon Sport", "b@decathlon.cz", "", ""],
    ]);
    expect(output.companies).toHaveLength(1);
    expect(output.dedupeReview.map((r) => r.reason)).toContain(
      "SAME_DOMAIN_DIFFERENT_NAME",
    );
  });

  it("flags a row with no identity signal for manual review", () => {
    const output = run([["", "someone@gmail.com", "", ""]]);
    expect(output.dedupeReview.map((r) => r.reason)).toContain("NO_IDENTITY_SIGNAL");
  });

  it("records where each review item came from", () => {
    const output = run([
      ["Acme", "info@acme.cz", "", ""],
      ["Acme", "info@acme.sk", "", ""],
    ]);
    const item = output.dedupeReview[0];
    expect(item?.left.sheetName).toBe("AMBIGUOUS");
    expect(item?.left.rowNumber).toBeGreaterThanOrEqual(2);
  });

  it("builds a usable header map from the short fixture header row", () => {
    expect(buildHeaderMap(headerRow).usable).toBe(true);
  });
});
