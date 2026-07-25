/**
 * Legacy row parser — turns one spreadsheet row into a typed, validated record
 * while preserving full lineage back to the exact cell range it came from.
 *
 * The legacy control definitions implemented here (agreed with the business):
 *
 *   lead row   a non-empty row that has a company name OR an e-mail
 *   contacted  the `First Email SENT?` column says SENT
 *   replied    `Lead Status` is exactly ANSWERED_FIRST / ANSWERED_SECOND /
 *              ANSWERED_THIRD
 *   excluded   `Lead Status` is INVALID_LEAD / DO_NOT_SEND / DO_NOT_CONTACT
 *   available  lead row AND not contacted AND not excluded
 *
 * These are LEGACY verification rules for the current spreadsheet, kept
 * deliberately separate from the new event-based domain logic. They exist so the
 * new system's output can be reconciled against numbers the business already
 * knows.
 */

import {
  LEGACY_ANSWERED_STATUSES,
  LEGACY_EXCLUDED_STATUSES,
  type LegacyAnsweredStatus,
  type LegacyExcludedStatus,
} from "@/server/domain/enums";
import type { BrandId, PersonId, SheetSourceRow } from "@/server/domain/entities";
import { collapseWhitespace, fingerprint, foldDiacritics } from "@/server/lib/text";
import { cell, LEAD_FIELDS, type HeaderMap, type LeadField } from "@/server/sheets/header-map";

// ---------------------------------------------------------------------------
// Cell-level predicates
// ---------------------------------------------------------------------------

/** Trim, collapse whitespace, upper-case, drop wrapping punctuation. */
function normalizeFlag(value: string): string {
  const folded = collapseWhitespace(foldDiacritics(value)).toUpperCase();
  return folded.replace(/^[^A-Z0-9]+/, "").replace(/[^A-Z0-9]+$/, "");
}

export const SENT_MARKER = "SENT";

const NEGATION_PREFIXES = ["NOT ", "NE", "NO ", "NIE "];

export interface SentFlagResult {
  readonly isSent: boolean;
  /** Set when the cell was not a clean exact match, so deviations stay visible. */
  readonly warning: string | null;
}

/**
 * Decide whether a `... SENT?` cell means "this e-mail went out".
 *
 * Normalisation is robust (whitespace, case, diacritics, wrapping punctuation)
 * but the business meaning is not widened: a value that merely CONTAINS "SENT"
 * is accepted only when it has no negation prefix, and it is flagged as a
 * warning so the row can be inspected. `NOT SENT` / `NESENT` never count.
 */
export function evaluateSentFlag(value: string): SentFlagResult {
  const normalized = normalizeFlag(value);
  if (!normalized) return { isSent: false, warning: null };
  if (normalized === SENT_MARKER) return { isSent: true, warning: null };

  if (!normalized.includes(SENT_MARKER)) {
    return { isSent: false, warning: null };
  }
  if (NEGATION_PREFIXES.some((p) => normalized.startsWith(p))) {
    return {
      isSent: false,
      warning: `sent flag "${value}" looks negated and was NOT counted as sent`,
    };
  }
  return {
    isSent: true,
    warning: `sent flag "${value}" is not an exact "SENT" match but was counted as sent`,
  };
}

/** Normalize a `Lead Status` cell: trim, collapse, upper-case, spaces→underscore. */
export function normalizeLeadStatus(value: string): string {
  const base = collapseWhitespace(foldDiacritics(value)).toUpperCase();
  return base.replace(/[\s-]+/g, "_");
}

export function answeredStatusOf(value: string): LegacyAnsweredStatus | null {
  const normalized = normalizeLeadStatus(value);
  return (LEGACY_ANSWERED_STATUSES as readonly string[]).includes(normalized)
    ? (normalized as LegacyAnsweredStatus)
    : null;
}

export function excludedStatusOf(value: string): LegacyExcludedStatus | null {
  const normalized = normalizeLeadStatus(value);
  return (LEGACY_EXCLUDED_STATUSES as readonly string[]).includes(normalized)
    ? (normalized as LegacyExcludedStatus)
    : null;
}

// ---------------------------------------------------------------------------
// Parsed row
// ---------------------------------------------------------------------------

export interface ParsedLegacyRow {
  readonly lineage: SheetSourceRow;

  /** Verbatim, trimmed values by canonical field. */
  readonly companyName: string;
  readonly email: string;
  readonly website: string;
  readonly phone: string;
  readonly notes: string;
  readonly leadStatusRaw: string;

  /** True when the row represents a lead at all. */
  readonly isLeadRow: boolean;
  /** True when the first e-mail was sent. */
  readonly isContacted: boolean;
  readonly answeredStatus: LegacyAnsweredStatus | null;
  readonly excludedStatus: LegacyExcludedStatus | null;
  /** Legacy control definition of "available". */
  readonly isAvailableRow: boolean;

  readonly validationErrors: readonly string[];
  readonly validationWarnings: readonly string[];
}

export interface ParseRowContext {
  /** The import run this row belongs to. Carried into the lineage record. */
  readonly importRunId: string;
  readonly spreadsheetId: string;
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly fetchedAt: string;
  readonly headerMap: HeaderMap;
}

function trimmed(map: HeaderMap, row: readonly string[], field: LeadField): string {
  return cell(map, row, field).trim();
}

/**
 * Parse one row.
 *
 * @param rowNumber 1-based row number as shown in the Sheets UI (header included).
 */
export function parseLegacyRow(
  row: readonly string[],
  rowNumber: number,
  context: ParseRowContext,
): ParsedLegacyRow {
  const { headerMap } = context;
  const errors: string[] = [];
  const warnings: string[] = [];

  const companyName = trimmed(headerMap, row, "companyName");
  const email = trimmed(headerMap, row, "email");
  const website = trimmed(headerMap, row, "website");
  const phone = trimmed(headerMap, row, "phone");
  const notes = trimmed(headerMap, row, "notes");
  const leadStatusRaw = trimmed(headerMap, row, "leadStatus");

  // --- lineage -------------------------------------------------------------
  const rawValues: Record<string, string> = {};
  for (const field of LEAD_FIELDS) {
    const index = headerMap.columns.get(field);
    if (index === undefined) continue;
    rawValues[field] = row[index] ?? "";
  }

  const lineage: SheetSourceRow = {
    importRunId: context.importRunId,
    spreadsheetId: context.spreadsheetId,
    sheetName: context.sheetName,
    rowNumber,
    rawValues,
    rawFingerprint: fingerprint(rawValues),
    brandId: context.brandId,
    ownerId: context.ownerId,
    fetchedAt: context.fetchedAt,
  };

  // --- lead row? -----------------------------------------------------------
  const isLeadRow = companyName.length > 0 || email.length > 0;

  // --- contacted -----------------------------------------------------------
  const sentFlag = evaluateSentFlag(cell(headerMap, row, "firstEmailSent"));
  if (sentFlag.warning) warnings.push(sentFlag.warning);

  // --- status --------------------------------------------------------------
  const answeredStatus = answeredStatusOf(leadStatusRaw);
  const excludedStatus = excludedStatusOf(leadStatusRaw);
  if (
    leadStatusRaw &&
    !answeredStatus &&
    !excludedStatus &&
    normalizeLeadStatus(leadStatusRaw) !== ""
  ) {
    // Unknown vocabulary is recorded, never silently mapped onto a known status.
    warnings.push(`unrecognised Lead Status "${leadStatusRaw}"`);
  }

  // --- validation ----------------------------------------------------------
  if (isLeadRow && !email) {
    warnings.push("lead row has no e-mail address");
  }
  if (isLeadRow && !companyName) {
    warnings.push("lead row has no company name");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push(`e-mail "${email}" is not a valid address`);
  }
  if (answeredStatus && !sentFlag.isSent) {
    // A reply without a recorded send is a real inconsistency in the source and
    // a likely cause of a benchmark mismatch — surface it, do not "fix" it.
    warnings.push(
      `Lead Status is ${answeredStatus} but the first e-mail is not marked SENT`,
    );
  }

  const isContacted = isLeadRow && sentFlag.isSent;
  const isAvailableRow = isLeadRow && !isContacted && excludedStatus === null;

  return {
    lineage,
    companyName,
    email,
    website,
    phone,
    notes,
    leadStatusRaw,
    isLeadRow,
    isContacted,
    answeredStatus,
    excludedStatus,
    isAvailableRow,
    validationErrors: errors,
    validationWarnings: warnings,
  };
}

/** Pad ragged rows so a missing trailing cell reads as `""`, not `undefined`. */
export function padRow(row: readonly string[], width: number): string[] {
  const out = [...row];
  while (out.length < width) out.push("");
  return out;
}
