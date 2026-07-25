import { describe, expect, it } from "vitest";

import {
  BRAND_IDS,
  BRAND_MEMBERSHIPS,
  BRANDS,
  brandIdsForPerson,
  peopleForBrand,
  PEOPLE,
} from "@/server/config/brands";
import {
  LEGACY_LEAD_SHEETS,
  legacyLeadSheetNames,
  NON_LEAD_SHEETS,
  normalizeSheetName,
  resolveSheet,
} from "@/server/config/legacy-sheets";

describe("brand catalog", () => {
  it("declares exactly the four brands", () => {
    expect([...BRAND_IDS]).toEqual(["effitex", "replion", "eniq", "speekly"]);
    expect(BRANDS.map((b) => b.displayName)).toEqual([
      "Effitex",
      "Replion",
      "Eniq",
      "Speekly",
    ]);
  });

  it("models person -> brand as many-to-many, not one-to-one", () => {
    // The type and the data must both allow a person on several brands.
    const extended = [
      ...BRAND_MEMBERSHIPS,
      { personId: "mikeska", brandId: "eniq" as const, role: "outreach", isActive: true },
    ];
    const brandsForMikeska = extended
      .filter((m) => m.personId === "mikeska" && m.isActive)
      .map((m) => m.brandId);
    expect(brandsForMikeska).toEqual(["effitex", "eniq"]);
  });

  it("assigns six people to Effitex and one to Replion today", () => {
    expect(peopleForBrand("effitex")).toHaveLength(6);
    expect(peopleForBrand("replion").map((p) => p.lastName)).toEqual(["Richtr"]);
  });

  it("has no outreach people for Eniq or Speekly yet", () => {
    expect(peopleForBrand("eniq")).toHaveLength(0);
    expect(peopleForBrand("speekly")).toHaveLength(0);
  });

  it("gives every configured person at least one brand", () => {
    for (const person of PEOPLE) {
      expect(brandIdsForPerson(person.id).length).toBeGreaterThan(0);
    }
  });
});

describe("sheet -> brand + owner map", () => {
  it("maps the Richtr sheet to Replion", () => {
    const result = resolveSheet("RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!");
    expect(result.kind).toBe("lead_sheet");
    if (result.kind !== "lead_sheet") return;
    expect(result.sheet.brandId).toBe("replion");
    expect(result.sheet.ownerId).toBe("richtr");
    expect(result.matchedBy).toBe("exact");
    expect(result.sheet.sendingBlockedBySheetName).toBe(true);
  });

  it.each([
    ["VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!", "verner"],
    ["MIKESKA FIRMY LEADY", "mikeska"],
    ["TOMASEK FIRMY LEADY", "tomasek"],
    ["!! VONDRACEK FIRMY LEADY", "vondracek"],
    ["!! PROCHAZKA FIRMY LEADY", "prochazka"],
    ["!! BARTAK FIRMY LEADYY", "bartak"],
  ])("maps %s to Effitex / %s", (sheetName, ownerId) => {
    const result = resolveSheet(sheetName);
    expect(result.kind).toBe("lead_sheet");
    if (result.kind !== "lead_sheet") return;
    expect(result.sheet.brandId).toBe("effitex");
    expect(result.sheet.ownerId).toBe(ownerId);
    expect(result.matchedBy).toBe("exact");
  });

  it("preserves the double space in the Verner sheet title", () => {
    // A "tidied" single-space title must not match exactly — the real sheet has
    // two spaces, and silently accepting either would hide a rename.
    const exact = LEGACY_LEAD_SHEETS.find((s) => s.ownerId === "verner");
    expect(exact?.sheetName).toContain("-  TEDKA");
  });

  it("still resolves a title whose whitespace drifted, but flags it", () => {
    const result = resolveSheet("VERNER FIRMY LEADY - TEDKA NEPOSILAT ZATIM!!!");
    expect(result.kind).toBe("lead_sheet");
    if (result.kind !== "lead_sheet") return;
    expect(result.matchedBy).toBe("normalized");
  });

  it("treats Templates as a non-lead sheet", () => {
    expect(resolveSheet("Templates").kind).toBe("non_lead_sheet");
    expect(NON_LEAD_SHEETS).toContain("Templates");
    expect(legacyLeadSheetNames()).not.toContain("Templates");
  });

  it("never guesses a brand for an unknown sheet", () => {
    const result = resolveSheet("NOVY LIST ENIQ LEADY");
    expect(result.kind).toBe("unmapped");
  });

  it("normalizes whitespace and case for comparison", () => {
    expect(normalizeSheetName("  a   b ")).toBe("A B");
  });

  it("covers all seven lead sheets with unique owners", () => {
    expect(LEGACY_LEAD_SHEETS).toHaveLength(7);
    const owners = LEGACY_LEAD_SHEETS.map((s) => s.ownerId);
    expect(new Set(owners).size).toBe(7);
  });
});
