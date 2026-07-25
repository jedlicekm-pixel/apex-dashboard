import { describe, expect, it } from "vitest";

import { buildHeaderMap } from "@/server/sheets/header-map";
import {
  answeredStatusOf,
  evaluateSentFlag,
  excludedStatusOf,
  normalizeLeadStatus,
  padRow,
  parseLegacyRow,
} from "@/server/sheets/legacy-row-parser";
import { FIXTURE_FETCHED_AT, LEGACY_HEADER_ROW } from "../fixtures/legacy-sheets";


const headerMap = buildHeaderMap(LEGACY_HEADER_ROW);

const context = {
  importRunId: "import-test-1",
  spreadsheetId: "sheet-id",
  sheetName: "MIKESKA FIRMY LEADY",
  brandId: "effitex" as const,
  ownerId: "mikeska",
  fetchedAt: FIXTURE_FETCHED_AT,
  headerMap,
};

function makeRow(
  name: string,
  email: string,
  firstSent: string,
  leadStatus: string,
): string[] {
  return [name, email, "", "", firstSent, "", "", "", "", "", "", leadStatus];
}

describe("evaluateSentFlag", () => {
  it("counts an exact SENT", () => {
    expect(evaluateSentFlag("SENT")).toEqual({ isSent: true, warning: null });
  });

  it("normalizes case, whitespace and wrapping punctuation", () => {
    expect(evaluateSentFlag("  sent ").isSent).toBe(true);
    expect(evaluateSentFlag("SENT!").isSent).toBe(true);
  });

  it("treats an empty cell as not sent, without a warning", () => {
    expect(evaluateSentFlag("")).toEqual({ isSent: false, warning: null });
    expect(evaluateSentFlag("   ")).toEqual({ isSent: false, warning: null });
  });

  it("never counts a negated flag as sent", () => {
    expect(evaluateSentFlag("NOT SENT").isSent).toBe(false);
    expect(evaluateSentFlag("NESENT").isSent).toBe(false);
    expect(evaluateSentFlag("NOT SENT").warning).toBeTruthy();
  });

  it("warns when it accepts an inexact match, so the deviation is visible", () => {
    const result = evaluateSentFlag("SENT (manually)");
    expect(result.isSent).toBe(true);
    expect(result.warning).toContain("not an exact");
  });

  it("does not count an unrelated value", () => {
    expect(evaluateSentFlag("DRAFTED_CREATED").isSent).toBe(false);
  });
});

describe("lead status vocabulary", () => {
  it("normalizes spacing, case and dashes into the canonical form", () => {
    expect(normalizeLeadStatus(" answered first ")).toBe("ANSWERED_FIRST");
    expect(normalizeLeadStatus("answered-second")).toBe("ANSWERED_SECOND");
  });

  it.each(["ANSWERED_FIRST", "ANSWERED_SECOND", "ANSWERED_THIRD"])(
    "recognises %s as a legacy reply",
    (status) => {
      expect(answeredStatusOf(status)).toBe(status);
    },
  );

  it("does not treat anything else as a reply", () => {
    expect(answeredStatusOf("ANSWERED")).toBeNull();
    expect(answeredStatusOf("INVALID_LEAD")).toBeNull();
    expect(answeredStatusOf("")).toBeNull();
  });

  it.each(["INVALID_LEAD", "DO_NOT_SEND", "DO_NOT_CONTACT"])(
    "recognises %s as excluded",
    (status) => {
      expect(excludedStatusOf(status)).toBe(status);
    },
  );
});

describe("parseLegacyRow", () => {
  it("recognises a lead row from a company name or an e-mail", () => {
    expect(parseLegacyRow(makeRow("Alza", "", "", ""), 2, context).isLeadRow).toBe(true);
    expect(parseLegacyRow(makeRow("", "a@b.cz", "", ""), 2, context).isLeadRow).toBe(true);
    expect(parseLegacyRow(makeRow("", "", "", ""), 2, context).isLeadRow).toBe(false);
  });

  it("does not treat a status-only row as a lead", () => {
    const parsed = parseLegacyRow(makeRow("", "", "SENT", "ANSWERED_FIRST"), 2, context);
    expect(parsed.isLeadRow).toBe(false);
    expect(parsed.isContacted).toBe(false);
  });

  it("marks a contacted, replied row correctly and excludes it from available", () => {
    const parsed = parseLegacyRow(
      makeRow("Decathlon", "a@decathlon.cz", "SENT", "ANSWERED_FIRST"),
      2,
      context,
    );
    expect(parsed.isContacted).toBe(true);
    expect(parsed.answeredStatus).toBe("ANSWERED_FIRST");
    expect(parsed.isAvailableRow).toBe(false);
  });

  it("counts an untouched lead as available", () => {
    const parsed = parseLegacyRow(makeRow("Alza", "info@alza.cz", "", ""), 3, context);
    expect(parsed.isAvailableRow).toBe(true);
  });

  it("excludes INVALID_LEAD and DO_NOT_SEND from available", () => {
    expect(
      parseLegacyRow(makeRow("X", "x@x.cz", "", "INVALID_LEAD"), 4, context).isAvailableRow,
    ).toBe(false);
    expect(
      parseLegacyRow(makeRow("Y", "y@y.cz", "", "DO_NOT_SEND"), 5, context).isAvailableRow,
    ).toBe(false);
  });

  it("preserves full source lineage", () => {
    const parsed = parseLegacyRow(
      makeRow("Decathlon", "a@decathlon.cz", "SENT", "ANSWERED_FIRST"),
      42,
      context,
    );
    expect(parsed.lineage.importRunId).toBe("import-test-1");
    expect(parsed.lineage.spreadsheetId).toBe("sheet-id");
    expect(parsed.lineage.sheetName).toBe("MIKESKA FIRMY LEADY");
    expect(parsed.lineage.rowNumber).toBe(42);
    expect(parsed.lineage.brandId).toBe("effitex");
    expect(parsed.lineage.ownerId).toBe("mikeska");
    expect(parsed.lineage.fetchedAt).toBe(FIXTURE_FETCHED_AT);
    expect(parsed.lineage.rawValues.companyName).toBe("Decathlon");
    expect(parsed.lineage.rawFingerprint).toMatch(/^[0-9a-f]{8}$/);
  });

  it("produces a stable fingerprint for identical raw values", () => {
    const a = parseLegacyRow(makeRow("A", "a@a.cz", "SENT", ""), 2, context);
    const b = parseLegacyRow(makeRow("A", "a@a.cz", "SENT", ""), 9, context);
    expect(a.lineage.rawFingerprint).toBe(b.lineage.rawFingerprint);
  });

  it("warns rather than fails on an incomplete row", () => {
    const parsed = parseLegacyRow(makeRow("Sportisimo", "", "SENT", ""), 6, context);
    expect(parsed.isLeadRow).toBe(true);
    expect(parsed.validationWarnings.join(" ")).toContain("no e-mail");
    expect(parsed.validationErrors).toEqual([]);
  });

  it("reports a malformed e-mail as a validation error", () => {
    const parsed = parseLegacyRow(makeRow("Broken", "not-an-email", "", ""), 7, context);
    expect(parsed.validationErrors.join(" ")).toContain("not a valid address");
  });

  it("flags an unknown Lead Status instead of mapping it onto a known one", () => {
    const parsed = parseLegacyRow(makeRow("X", "x@x.cz", "", "MAYBE_LATER"), 8, context);
    expect(parsed.answeredStatus).toBeNull();
    expect(parsed.excludedStatus).toBeNull();
    expect(parsed.validationWarnings.join(" ")).toContain("unrecognised Lead Status");
  });

  it("flags a reply recorded without a send, a likely source inconsistency", () => {
    const parsed = parseLegacyRow(makeRow("X", "x@x.cz", "", "ANSWERED_FIRST"), 9, context);
    expect(parsed.validationWarnings.join(" ")).toContain("not marked SENT");
  });

  it("handles a ragged row by padding it", () => {
    expect(padRow(["a"], 3)).toEqual(["a", "", ""]);
    const parsed = parseLegacyRow(padRow([], LEGACY_HEADER_ROW.length), 10, context);
    expect(parsed.isLeadRow).toBe(false);
  });
});
