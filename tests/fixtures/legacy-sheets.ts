/**
 * Fixtures modelled on the real legacy sheet layout.
 *
 * They exist so the whole pipeline — header recognition, row parsing,
 * deduplication, metrics — can be exercised with zero credentials and zero
 * network access. Real spreadsheet content is never committed.
 *
 * The data deliberately includes the awkward cases the real sheets contain:
 * a ragged/blank row, a negated sent flag, a lower-case status, a row with a
 * company name but no e-mail, and the same company reached by two brands.
 */

import { LEGACY_SPREADSHEET_ID } from "@/server/config/legacy-sheets";
import { buildHeaderMap } from "@/server/sheets/header-map";
import type { SheetInput } from "@/server/transform/pipeline";

export const FIXTURE_FETCHED_AT = "2026-07-26T00:00:00.000Z";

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
 * Effitex / Mikeška sheet.
 *
 * Expected: 8 source rows, 7 lead rows, 3 contacted, 2 replied, 2 excluded,
 * 3 available rows, 1 duplicate company × brand.
 */
export const MIKESKA_ROWS: readonly (readonly string[])[] = [
  row("Decathlon", "onlineshop@decathlon.cz", "SENT", "ANSWERED_FIRST"),
  row("Alza", "info@alza.cz", "", ""),
  row("Mironet", "obchod@mironet.cz", "", "INVALID_LEAD"),
  // Completely empty AND ragged — Google omits trailing empty cells.
  [],
  // Negated flag: must NOT count as contacted.
  row("Bauhaus", "info@bauhaus.cz", "NOT SENT", ""),
  // Company name but no e-mail: still a lead row, with a warning.
  row("Sportisimo", "", "SENT", "DO_NOT_SEND"),
  // Sloppy casing and spacing on both the flag and the status.
  row("Kamody", "info@kamody.cz", "sent ", "answered second"),
  // Same registrable domain as row 1 → same company, so this is a duplicate
  // (company × brand) even though the name differs.
  row("Decathlon CZ", "eshop@decathlon.cz", "", ""),
];

/**
 * Replion / Richtr sheet.
 *
 * Contains Decathlon again — one company, a second brand lead.
 * Expected: 2 source rows, 2 lead rows, 1 contacted, 1 replied, 1 available.
 */
export const RICHTR_ROWS: readonly (readonly string[])[] = [
  row("Decathlon", "kontakt@decathlon.cz", "SENT", "ANSWERED_FIRST"),
  row("Acme CZ", "info@acme.cz", "", ""),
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
}): SheetInput {
  return {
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
export function standardSheetInputs(): SheetInput[] {
  return [
    makeSheetInput({
      sheetName: MIKESKA_SHEET_NAME,
      brandId: "effitex",
      ownerId: "mikeska",
      rows: MIKESKA_ROWS,
    }),
    makeSheetInput({
      sheetName: RICHTR_SHEET_NAME,
      brandId: "replion",
      ownerId: "richtr",
      rows: RICHTR_ROWS,
    }),
  ];
}
