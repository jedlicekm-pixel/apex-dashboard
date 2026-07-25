import { describe, expect, it } from "vitest";

import {
  MixedSheetInputError,
  TRANSFORM_RULES_VERSION,
  transformSheets,
} from "@/server/transform/pipeline";
import { deriveAccountIdentity } from "@/server/transform/dedupe";
import { buildHeaderMap } from "@/server/sheets/header-map";
import {
  FIXTURE_IMPORT_RUN_ID,
  makeSheetInput,
  MIKESKA_SHEET_NAME,
  RICHTR_SHEET_NAME,
  standardSheetInputs,
} from "../fixtures/legacy-sheets";

describe("account identity derivation", () => {
  const base = { sheetName: "S", rowNumber: 2 };

  it("requires BOTH a domain and a name to allow a merge", () => {
    const id = deriveAccountIdentity({
      ...base,
      companyName: "Decathlon",
      email: "someone@gmail.com",
      website: "https://www.decathlon.cz/sport",
    });
    expect(id.signal).toBe("DOMAIN_AND_NAME");
    expect(id.key).toBe("acct:decathlon.cz|decathlon");
    expect(id.canAutoMerge).toBe(true);
    expect(id.organizationDomain).toBe("decathlon.cz");
  });

  it("accepts a corporate e-mail domain as the domain signal", () => {
    const id = deriveAccountIdentity({
      ...base,
      companyName: "Alza",
      email: "info@alza.cz",
      website: "",
    });
    expect(id.signal).toBe("DOMAIN_AND_NAME");
    expect(id.key).toBe("acct:alza.cz|alza");
  });

  it("never uses a free-provider domain as a company identifier", () => {
    const id = deriveAccountIdentity({
      ...base,
      companyName: "Pekárna Zdeněk",
      email: "zdenek@seznam.cz",
      website: "",
    });
    // Name only: no confirming signal, so it must not merge with anything.
    expect(id.signal).toBe("NAME_ONLY");
    expect(id.canAutoMerge).toBe(false);
    expect(id.key).toBe("row:S#2");
  });

  it("does not merge on a name alone", () => {
    const a = deriveAccountIdentity({ ...base, companyName: "Bistro", email: "", website: "" });
    const b = deriveAccountIdentity({
      sheetName: "S",
      rowNumber: 3,
      companyName: "Bistro",
      email: "",
      website: "",
    });
    expect(a.key).not.toBe(b.key);
    expect(a.ambiguity).toBe("NAME_WITHOUT_DOMAIN");
  });

  it("does not merge on a domain alone", () => {
    const a = deriveAccountIdentity({
      ...base,
      companyName: "",
      email: "info@clarionhotel.cz",
      website: "",
    });
    const b = deriveAccountIdentity({
      sheetName: "S",
      rowNumber: 3,
      companyName: "",
      email: "recepce@clarionhotel.cz",
      website: "",
    });
    expect(a.signal).toBe("DOMAIN_ONLY");
    expect(a.canAutoMerge).toBe(false);
    expect(a.key).not.toBe(b.key);
    // The organisation is still known, it just cannot resolve to one account.
    expect(a.organizationDomain).toBe("clarionhotel.cz");
  });

  it("strips legal suffixes and diacritics when normalizing a name", () => {
    const a = deriveAccountIdentity({
      ...base,
      companyName: "Nádrže s.r.o.",
      email: "info@nadrze.cz",
      website: "",
    });
    const b = deriveAccountIdentity({
      ...base,
      companyName: "nadrze",
      email: "info@nadrze.cz",
      website: "",
    });
    expect(a.key).toBe(b.key);
  });

  it("uses a per-row unique key when there is no signal at all", () => {
    const id = deriveAccountIdentity({ ...base, companyName: "", email: "", website: "" });
    expect(id.signal).toBe("NONE");
    expect(id.key).toBe("row:S#2");
    expect(id.ambiguity).toBe("NO_IDENTITY_SIGNAL");
  });
});

describe("transformSheets — integration over fixtures", () => {
  const output = transformSheets(standardSheetInputs());

  it("parses both sheets as usable and stamps the run", () => {
    expect(output.sheets).toHaveLength(2);
    expect(output.sheets.every((s) => s.usable)).toBe(true);
    expect(output.importRunId).toBe(FIXTURE_IMPORT_RUN_ID);
    expect(output.transformRulesVersion).toBe(TRANSFORM_RULES_VERSION);
  });

  it("refuses inputs from two different import runs", () => {
    const mixed = [
      ...standardSheetInputs("run-a").slice(0, 1),
      ...standardSheetInputs("run-b").slice(1),
    ];
    expect(() => transformSheets(mixed)).toThrow(MixedSheetInputError);
  });

  it("treats one account reached by two brands as ONE account", () => {
    const decathlon = output.companies.filter(
      (c) => c.identityKey === "acct:decathlon.cz|decathlon",
    );
    expect(decathlon).toHaveLength(1);
    expect([...(decathlon[0]?.sourceSheets ?? [])].sort()).toEqual(
      [MIKESKA_SHEET_NAME, RICHTR_SHEET_NAME].sort(),
    );
  });

  it("creates a separate brand lead per brand for that account", () => {
    const leads = output.brandLeads.filter(
      (l) => l.companyIdentityKey === "acct:decathlon.cz|decathlon" && !l.isDuplicate,
    );
    expect(leads.map((l) => l.brandId).sort()).toEqual(["effitex", "replion"]);
  });

  it("keeps a differently-named row on the SAME domain as its own account", () => {
    const keys = output.companies.map((c) => c.identityKey);
    expect(keys).toContain("acct:decathlon.cz|decathlon");
    expect(keys).toContain("acct:decathlon.cz|decathlon cz");
  });

  it("counts 8 accounts, 6 organisation domains and 9 brand leads", () => {
    expect(output.companies).toHaveLength(8);
    expect(output.organizationDomainCount).toBe(6);
    expect(output.brandLeads.filter((l) => !l.isDuplicate)).toHaveLength(9);
  });

  it("flags only the true duplicate (same name AND same domain)", () => {
    expect(output.duplicateRowCount).toBe(1);
    const duplicate = output.brandLeads.find((l) => l.isDuplicate);
    expect(duplicate?.brandId).toBe("effitex");
    expect(duplicate?.companyIdentityKey).toBe("acct:decathlon.cz|decathlon");
    expect(duplicate?.availability.blockers).toContain("DUPLICATE_COMPANY_BRAND");
  });

  it("does not duplicate a contact just because two brands work the account", () => {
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
    expect(output.brandLeads.some((l) => l.status === "REPLIED")).toBe(false);
    expect(replied.every((l) => l.status === "CONTACTED")).toBe(true);
  });

  it("maps exclusions onto disqualifying statuses", () => {
    const statuses = output.brandLeads.map((l) => l.status);
    expect(statuses).toContain("INVALID_LEAD");
    expect(statuses).toContain("DO_NOT_SEND");
  });

  it("keeps lineage, including the import run, on every brand lead", () => {
    for (const lead of output.brandLeads) {
      expect(lead.lineage.importRunId).toBe(FIXTURE_IMPORT_RUN_ID);
      expect(lead.lineage.sheetName).toBeTruthy();
      expect(lead.lineage.rowNumber).toBeGreaterThanOrEqual(2);
      expect(lead.lineage.brandId).toBe(lead.brandId);
      expect(lead.lineage.rawFingerprint).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it("reports import-run counts", () => {
    expect(output.counts).toEqual({
      fetchedRows: 11,
      validRows: 10,
      rejectedRows: 1,
      ambiguousRows: 1,
    });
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

  it("builds a usable header map from a short header row", () => {
    expect(buildHeaderMap(["Name", "Email", "First Email SENT?", "Lead Status"]).usable).toBe(
      true,
    );
  });
});
