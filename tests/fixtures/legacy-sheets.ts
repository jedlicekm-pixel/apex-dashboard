/**
 * Fixtures modelled on the real legacy sheet layout.
 *
 * They exist so the whole pipeline — header recognition, row parsing,
 * deduplication, metrics — can be exercised with zero credentials and zero
 * network access. Real spreadsheet content is never committed.
 *
 * The data deliberately includes the awkward cases the real sheets contain:
 * a ragged/blank row, a negated sent flag, a lower-case status, a row with a
 * company name but no e-mail, the same account reached by two brands, a
 * different account on a SHARED domain, and a genuine duplicate.
 */

import { LEGACY_SPREADSHEET_ID } from "@/server/config/legacy-sheets";
import { buildHeaderMap } from "@/server/sheets/header-map";
import type { SheetInput } from "@/server/transform/pipeline";

export const FIXTURE_FETCHED_AT = "2026-07-26T00:00:00.000Z";
export const FIXTURE_IMPORT_RUN_ID = "import-fixture-1";

/** Header row in the same order and spelling as the legacy sheets. */
export const LEGACY_HEADER_ROW: readonly string[] = [
  "Name",
  "Email",
  "First Email Sent At",
  "First Email DRAFTED?",
  "First Email SENT?",
  "Second Followup Email Sent At",
  "Second email DRAFTED?",
  "Second email SENT?",
  "Third Followup Email Sent At",
  "Third Followup Email DRAFTED?",
  "Third Followup Email SENT?",
  "Lead Status",
];

function row(
  name: string,
  email: string,
  firstSent: string,
  leadStatus: string,
): string[] {
  return [name, email, "", "", firstSent, "", "", "", "", "", "", leadStatus];
}

/**
 * Effitex / Mikeška sheet — 9 source rows.
 *
 * Expected: 8 lead rows, 3 contacted, 5 uncontacted, 2 replied, 1 invalid,
 * 0 blocked, 4 available rows, 1 duplicate account × brand.
 */
export const MIKESKA_ROWS: readonly (readonly string[])[] = [
  row("Decathlon", "onlineshop@decathlon.cz", "SENT", "ANSWERED_FIRST"),
  row("Alza", "info@alza.cz", "", ""),
  row("Mironet", "obchod@mironet.cz", "", "INVALID_LEAD"),
  // Completely empty AND ragged — Google omits trailing empty cells.
  [],
  // Negated flag: must NOT count as contacted.
  row("Bauhaus", "info@bauhaus.cz", "NOT SENT", ""),
  // Company name but no e-mail: a lead row, but the account identity cannot be
  // confirmed, so it must stay a separate outreach target.
  row("Sportisimo", "", "SENT", "DO_NOT_SEND"),
  // Sloppy casing and spacing on both the flag and the status.
  row("Kamody", "info@kamody.cz", "sent ", "answered second"),
  // SAME domain as row 1 but a DIFFERENT name — a separate account since
  // Phase 1.1, plus a review item. This is the Clarion-hotel shape.
  row("Decathlon CZ", "eshop@decathlon.cz", "", ""),
  // Same name AND same domain as row 1 — a genuine duplicate.
  row("Decathlon", "onlineshop@decathlon.cz", "", ""),
];

/**
 * Replion / Richtr sheet — 2 source rows.
 *
 * Contains Decathlon again — one account, a second brand lead.
 */
export const RICHTR_ROWS: readonly (readonly string[])[] = [
  row("Decathlon", "kontakt@decathlon.cz", "SENT", "ANSWERED_FIRST"),
  row("Acme CZ", "info@acme.cz", "", ""),
];

/**
 * The case Phase 1.1 exists to fix: four hotels of one chain, one domain, four
 * separate outreach targets.
 */
export const CLARION_ROWS: readonly (readonly string[])[] = [
  row("Clarion Congress Hotel Prague", "prague@clarionhotel.cz", "", ""),
  row("Clarion Hotel Prague Old Town", "oldtown@clarionhotel.cz", "", ""),
  row("Clarion Hotel Prague City", "city@clarionhotel.cz", "", ""),
  row("Clarion Congress Hotel České Budějovice", "budejovice@clarionhotel.cz", "", ""),
];

export const MIKESKA_SHEET_NAME = "MIKESKA FIRMY LEADY";
export const RICHTR_SHEET_NAME = "RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!";

/** Build a `SheetInput` from a header row + data rows. */
export function makeSheetInput(params: {
  sheetName: string;
  brandId: SheetInput["brandId"];
  ownerId: string;
  rows: readonly (readonly string[])[];
  headerRow?: readonly string[];
  importRunId?: string;
}): SheetInput {
  return {
    importRunId: params.importRunId ?? FIXTURE_IMPORT_RUN_ID,
    spreadsheetId: LEGACY_SPREADSHEET_ID,
    sheetName: params.sheetName,
    brandId: params.brandId,
    ownerId: params.ownerId,
    headerMap: buildHeaderMap(params.headerRow ?? LEGACY_HEADER_ROW),
    rows: params.rows,
    firstDataRowNumber: 2,
    fetchedAt: FIXTURE_FETCHED_AT,
  };
}

/** The standard two-sheet, two-brand fixture set. */
export function standardSheetInputs(importRunId = FIXTURE_IMPORT_RUN_ID): SheetInput[] {
  return [
    makeSheetInput({
      sheetName: MIKESKA_SHEET_NAME,
      brandId: "effitex",
      ownerId: "mikeska",
      rows: MIKESKA_ROWS,
      importRunId,
    }),
    makeSheetInput({
      sheetName: RICHTR_SHEET_NAME,
      brandId: "replion",
      ownerId: "richtr",
      rows: RICHTR_ROWS,
      importRunId,
    }),
  ];
}
