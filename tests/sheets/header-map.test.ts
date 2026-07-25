import { describe, expect, it } from "vitest";

import { buildHeaderMap, cell, normalizeHeader } from "@/server/sheets/header-map";
import { LEGACY_HEADER_ROW } from "../fixtures/legacy-sheets";

describe("normalizeHeader", () => {
  it("folds case, diacritics, punctuation and whitespace", () => {
    expect(normalizeHeader("First Email SENT?")).toBe("first email sent");
    expect(normalizeHeader("  Lead   Status  ")).toBe("lead status");
    expect(normalizeHeader("Poznámka")).toBe("poznamka");
  });
});

describe("buildHeaderMap", () => {
  it("maps the real legacy header row and is usable", () => {
    const map = buildHeaderMap(LEGACY_HEADER_ROW);
    expect(map.usable).toBe(true);
    expect(map.missingRequiredFields).toEqual([]);
    expect(map.columns.get("companyName")).toBe(0);
    expect(map.columns.get("email")).toBe(1);
    expect(map.columns.get("firstEmailSent")).toBe(4);
    expect(map.columns.get("leadStatus")).toBe(11);
  });

  it("keeps 'sent at' and 'sent' as different fields", () => {
    // Collapsing these would turn a date column into a contacted signal and
    // silently inflate the outreach numbers.
    const map = buildHeaderMap(LEGACY_HEADER_ROW);
    expect(map.columns.get("firstEmailSentAt")).toBe(2);
    expect(map.columns.get("firstEmailSent")).toBe(4);
    expect(map.columns.get("firstEmailSentAt")).not.toBe(map.columns.get("firstEmailSent"));
  });

  it("is unusable when the SENT flag column is absent", () => {
    const map = buildHeaderMap(["Name", "Email", "Lead Status"]);
    expect(map.usable).toBe(false);
    expect(map.missingRequiredFields).toContain("firstEmailSent");
  });

  it("is unusable when there is no company name and no e-mail column", () => {
    const map = buildHeaderMap(["First Email SENT?", "Lead Status"]);
    expect(map.usable).toBe(false);
    expect(map.missingRequiredFields).toContain("companyName");
  });

  it("reports unmapped headers instead of ignoring them", () => {
    const map = buildHeaderMap([...LEGACY_HEADER_ROW, "Nějaký nový sloupec"]);
    expect(map.unmappedHeaders).toEqual(["Nějaký nový sloupec"]);
    expect(map.usable).toBe(true);
  });

  it("keeps the leftmost column when a field appears twice", () => {
    const map = buildHeaderMap(["Name", "Email", "First Email SENT?", "Lead Status", "Email"]);
    expect(map.columns.get("email")).toBe(1);
    expect(map.duplicateFields).toContain("email");
  });

  it("reads a cell by field and returns empty string for a missing column", () => {
    const map = buildHeaderMap(["Name", "Email", "First Email SENT?", "Lead Status"]);
    const row = ["Decathlon", "a@b.cz", "SENT", "ANSWERED_FIRST"];
    expect(cell(map, row, "companyName")).toBe("Decathlon");
    expect(cell(map, row, "phone")).toBe("");
  });
});
