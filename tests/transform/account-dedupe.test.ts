/**
 * Phase 1.1 regression tests for account deduplication.
 *
 * The bug these exist to prevent: treating a shared domain as proof of one
 * account, which collapsed four Clarion hotels into a single opportunity.
 */

import { describe, expect, it } from "vitest";

import { transformSheets } from "@/server/transform/pipeline";
import { CLARION_ROWS, makeSheetInput } from "../fixtures/legacy-sheets";

const SHORT_HEADER = ["Name", "Email", "First Email SENT?", "Lead Status"];

function run(rows: readonly (readonly string[])[], headerRow = SHORT_HEADER) {
  return transformSheets([
    makeSheetInput({
      sheetName: "DEDUPE TEST",
      brandId: "effitex",
      ownerId: "mikeska",
      headerRow,
      rows,
    }),
  ]);
}

describe("1. four Clarion hotels on one domain stay four outreach targets", () => {
  const output = transformSheets([
    makeSheetInput({
      sheetName: "CLARION TEST",
      brandId: "effitex",
      ownerId: "mikeska",
      rows: CLARION_ROWS,
    }),
  ]);

  it("produces four separate accounts", () => {
    expect(output.companies).toHaveLength(4);
    expect(new Set(output.companies.map((c) => c.identityKey)).size).toBe(4);
  });

  it("produces four separate brand leads, none marked duplicate", () => {
    expect(output.brandLeads).toHaveLength(4);
    expect(output.brandLeads.filter((l) => l.isDuplicate)).toHaveLength(0);
    expect(output.duplicateRowCount).toBe(0);
  });

  it("keeps all four available — none is blocked as a duplicate", () => {
    expect(output.brandLeads.every((l) => l.availability.isAvailable)).toBe(true);
  });

  it("still shows they belong to ONE organisation", () => {
    expect(output.organizationDomainCount).toBe(1);
    expect(
      output.companies.every((c) => c.organizationDomain === "clarionhotel.cz"),
    ).toBe(true);
  });

  it("raises the shared domain for review exactly once, not once per hotel", () => {
    const items = output.dedupeReview.filter(
      (r) => r.reason === "SAME_DOMAIN_DIFFERENT_NAME",
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.suggestedAction).toContain("merge only if truly identical");
  });

  it("preserves each hotel's own name", () => {
    const names = output.companies.map((c) => c.displayName).sort();
    expect(names).toEqual(
      [
        "Clarion Congress Hotel Prague",
        "Clarion Hotel Prague Old Town",
        "Clarion Hotel Prague City",
        "Clarion Congress Hotel České Budějovice",
      ].sort(),
    );
  });
});

describe("2. same domain + different name → review item, no auto-merge", () => {
  const output = run([
    ["Decathlon", "a@decathlon.cz", "", ""],
    ["Decathlon Sport", "b@decathlon.cz", "", ""],
  ]);

  it("keeps two accounts", () => {
    expect(output.companies).toHaveLength(2);
  });

  it("records the ambiguity for a human", () => {
    const reasons = output.dedupeReview.map((r) => r.reason);
    expect(reasons).toContain("SAME_DOMAIN_DIFFERENT_NAME");
  });

  it("explains that branches and franchises legitimately share a domain", () => {
    const item = output.dedupeReview.find(
      (r) => r.reason === "SAME_DOMAIN_DIFFERENT_NAME",
    );
    expect(item?.detail).toContain("SEPARATE outreach targets");
  });
});

describe("3. same name + different domain → no auto-merge", () => {
  const output = run([
    ["Acme", "info@acme.cz", "", ""],
    ["Acme", "info@acme.sk", "", ""],
  ]);

  it("keeps two accounts", () => {
    expect(output.companies).toHaveLength(2);
    expect(output.duplicateRowCount).toBe(0);
  });

  it("records the ambiguity", () => {
    expect(output.dedupeReview.map((r) => r.reason)).toContain(
      "SAME_NAME_DIFFERENT_DOMAIN",
    );
  });
});

describe("4. same name AND same domain → merged", () => {
  const output = run([
    ["Alza", "info@alza.cz", "", ""],
    ["alza", "obchod@alza.cz", "", ""],
  ]);

  it("collapses into one account", () => {
    expect(output.companies).toHaveLength(1);
    expect(output.companies[0]?.identityKey).toBe("acct:alza.cz|alza");
    expect(output.companies[0]?.canAutoMerge).toBe(true);
  });

  it("marks the second row as a duplicate opportunity for this brand", () => {
    expect(output.duplicateRowCount).toBe(1);
    expect(output.brandLeads.filter((l) => l.isDuplicate)).toHaveLength(1);
  });

  it("raises no ambiguity — the signals agree", () => {
    expect(output.dedupeReview).toHaveLength(0);
  });
});

describe("weak signals never merge", () => {
  it("two nameless rows on one domain stay separate", () => {
    const output = run([
      ["", "info@clarionhotel.cz", "", ""],
      ["", "recepce@clarionhotel.cz", "", ""],
    ]);
    expect(output.companies).toHaveLength(2);
    expect(output.dedupeReview.map((r) => r.reason)).toContain("DOMAIN_WITHOUT_NAME");
  });

  it("two identically-named rows without a domain stay separate", () => {
    const output = run([
      ["Bistro", "", "", ""],
      ["Bistro", "", "", ""],
    ]);
    expect(output.companies).toHaveLength(2);
    expect(output.dedupeReview.map((r) => r.reason)).toContain("NAME_WITHOUT_DOMAIN");
  });

  it("a free-provider e-mail is never a company identifier", () => {
    const output = run([
      ["", "someone@gmail.com", "", ""],
      ["", "other@gmail.com", "", ""],
    ]);
    expect(output.companies).toHaveLength(2);
    expect(output.dedupeReview.map((r) => r.reason)).toContain("NO_IDENTITY_SIGNAL");
  });

  it("counts weak-signal rows as ambiguous in the import counts", () => {
    const output = run([
      ["Bistro", "", "", ""],
      ["Alza", "info@alza.cz", "", ""],
    ]);
    expect(output.counts.ambiguousRows).toBe(1);
  });
});
