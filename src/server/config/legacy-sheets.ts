/**
 * THE single explicit `sheetName → brandId + ownerId` map.
 *
 * This is an ADAPTER for legacy data that lives in Google Sheets, nothing else.
 * Rules that must be respected by every caller:
 *
 *  1. This file is the ONLY place where a sheet name may be turned into a brand
 *     or an owner. No component, API route, service or parser may re-derive
 *     brand attribution from a sheet title, a person's name, a mailbox address
 *     or any other indirect text.
 *  2. In the new domain model `brandId` is stored explicitly on the entity. The
 *     map exists so historical rows can be attributed once, on read.
 *  3. Sheet names are matched EXACTLY first. A normalized fallback exists only
 *     to survive whitespace drift, and when it fires the result says so, so the
 *     drift stays visible instead of silently passing.
 *
 * Sheet titles below are copied verbatim, including the irregularities that are
 * really in the spreadsheet:
 *   - "VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!" has a DOUBLE space
 *   - "!! BARTAK FIRMY LEADYY" ends with a doubled Y
 *   - three sheets are prefixed with "!!"
 * Do not "tidy" these strings.
 */

import type { BrandId, PersonId } from "@/server/domain";

export interface LegacyLeadSheet {
  /** Verbatim sheet title as it exists in the spreadsheet. */
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  /**
   * True when the sheet title itself declares that sending is on hold
   * ("NEPOSILAT"). Phase 1 never sends anything, so this flag is currently
   * documentation + a guard rail for any future sending code.
   */
  readonly sendingBlockedBySheetName: boolean;
}

/** Spreadsheet that currently holds every legacy lead sheet. */
export const LEGACY_SPREADSHEET_ID = "1SZ0zbvwEco4LiytGBO9WXbEY00O3eqISEgJtSUFKCsw";

/** Human-readable name of that spreadsheet, for reporting only. */
export const LEGACY_SPREADSHEET_NAME = "Effitex leady v3";

export const LEGACY_LEAD_SHEETS: readonly LegacyLeadSheet[] = [
  {
    sheetName: "RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!",
    brandId: "replion",
    ownerId: "richtr",
    sendingBlockedBySheetName: true,
  },
  {
    sheetName: "VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!",
    brandId: "effitex",
    ownerId: "verner",
    sendingBlockedBySheetName: true,
  },
  {
    sheetName: "MIKESKA FIRMY LEADY",
    brandId: "effitex",
    ownerId: "mikeska",
    sendingBlockedBySheetName: false,
  },
  {
    sheetName: "TOMASEK FIRMY LEADY",
    brandId: "effitex",
    ownerId: "tomasek",
    sendingBlockedBySheetName: false,
  },
  {
    sheetName: "!! VONDRACEK FIRMY LEADY",
    brandId: "effitex",
    ownerId: "vondracek",
    sendingBlockedBySheetName: false,
  },
  {
    sheetName: "!! PROCHAZKA FIRMY LEADY",
    brandId: "effitex",
    ownerId: "prochazka",
    sendingBlockedBySheetName: false,
  },
  {
    sheetName: "!! BARTAK FIRMY LEADYY",
    brandId: "effitex",
    ownerId: "bartak",
    sendingBlockedBySheetName: false,
  },
];

/**
 * Sheets that exist in the spreadsheet but are NOT lead sheets. `Templates`
 * holds e-mail templates; it must never be parsed as leads.
 */
export const NON_LEAD_SHEETS: readonly string[] = ["Templates"];

/** Collapse whitespace and upper-case, so " A  B " and "a b" compare equal. */
export function normalizeSheetName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toUpperCase();
}

const EXACT = new Map<string, LegacyLeadSheet>(
  LEGACY_LEAD_SHEETS.map((s) => [s.sheetName, s]),
);
const NORMALIZED = new Map<string, LegacyLeadSheet>(
  LEGACY_LEAD_SHEETS.map((s) => [normalizeSheetName(s.sheetName), s]),
);
const NON_LEAD_NORMALIZED = new Set(NON_LEAD_SHEETS.map(normalizeSheetName));

export type SheetResolution =
  | { kind: "lead_sheet"; sheet: LegacyLeadSheet; matchedBy: "exact" | "normalized" }
  | { kind: "non_lead_sheet"; sheetName: string }
  | { kind: "unmapped"; sheetName: string };

/**
 * Resolve a sheet title to its brand + owner.
 *
 * An unmapped sheet is NEVER guessed at. It is returned as `unmapped` so the
 * caller can surface it for review — a new sheet appearing in the spreadsheet
 * is a business event that a human should map deliberately.
 */
export function resolveSheet(sheetName: string): SheetResolution {
  const exact = EXACT.get(sheetName);
  if (exact) return { kind: "lead_sheet", sheet: exact, matchedBy: "exact" };

  const normalized = normalizeSheetName(sheetName);
  if (NON_LEAD_NORMALIZED.has(normalized)) {
    return { kind: "non_lead_sheet", sheetName };
  }

  const loose = NORMALIZED.get(normalized);
  if (loose) return { kind: "lead_sheet", sheet: loose, matchedBy: "normalized" };

  return { kind: "unmapped", sheetName };
}

/** Every sheet title Phase 1 is allowed to read, lead sheets only. */
export function legacyLeadSheetNames(): string[] {
  return LEGACY_LEAD_SHEETS.map((s) => s.sheetName);
}
