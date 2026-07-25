/**
 * Header recognition for the legacy lead sheets.
 *
 * DESIGN DECISION — match by header text, not by column letter:
 * The legacy sheets were maintained by hand over a long period; a column
 * inserted in the middle would silently shift a letter-based reader and every
 * number after it would be wrong, with no error. Matching on the header text
 * fails loudly instead: an unrecognised or missing header is reported, and the
 * affected sheet's metrics are marked unavailable rather than guessed.
 *
 * Header text is normalised before comparison (diacritics folded, punctuation
 * dropped, whitespace collapsed, trailing "?" removed), so `First Email SENT?`,
 * `first email sent` and `First  Email  Sent ?` all resolve to the same field.
 */

import { collapseWhitespace, foldDiacritics } from "@/server/lib/text";

/** Canonical fields the parser understands. */
export const LEAD_FIELDS = [
  "companyName",
  "email",
  "website",
  "phone",
  "firstEmailSentAt",
  "firstEmailDrafted",
  "firstEmailSent",
  "secondEmailSentAt",
  "secondEmailDrafted",
  "secondEmailSent",
  "thirdEmailSentAt",
  "thirdEmailDrafted",
  "thirdEmailSent",
  "leadStatus",
  "notes",
] as const;

export type LeadField = (typeof LEAD_FIELDS)[number];

/** Normalize a header cell to its comparison form. */
export function normalizeHeader(raw: string): string {
  const folded = foldDiacritics(raw);
  const withoutPunctuation = folded.replace(/[?:.\-_/\\]+/g, " ");
  return collapseWhitespace(withoutPunctuation.replace(/[^a-z0-9 ]+/g, " "));
}

/**
 * Accepted normalized spellings per field.
 *
 * Note the deliberate distinction between `... sent` (a state flag) and
 * `... sent at` (a timestamp). Collapsing those two would turn a date column
 * into a "contacted" signal and silently inflate the outreach numbers.
 */
const FIELD_ALIASES: Readonly<Record<LeadField, readonly string[]>> = {
  companyName: ["name", "company", "company name", "firma", "nazev firmy", "nazev", "jmeno"],
  email: ["email", "e mail", "mail", "emailova adresa"],
  website: ["website", "web", "url", "webova stranka", "stranky", "domena"],
  phone: ["phone", "telefon", "tel", "mobil", "phone number"],
  firstEmailSentAt: ["first email sent at"],
  firstEmailDrafted: ["first email drafted"],
  firstEmailSent: ["first email sent"],
  secondEmailSentAt: [
    "second followup email sent at",
    "second follow up email sent at",
    "second email sent at",
  ],
  secondEmailDrafted: ["second email drafted", "second followup email drafted"],
  secondEmailSent: ["second email sent", "second followup email sent"],
  thirdEmailSentAt: [
    "third followup email sent at",
    "third follow up email sent at",
    "third email sent at",
  ],
  thirdEmailDrafted: ["third followup email drafted", "third email drafted"],
  thirdEmailSent: ["third followup email sent", "third email sent"],
  leadStatus: ["lead status", "status", "stav", "stav leadu"],
  notes: ["notes", "note", "poznamka", "poznamky", "comment"],
};

const ALIAS_TO_FIELD = new Map<string, LeadField>();
for (const field of LEAD_FIELDS) {
  for (const alias of FIELD_ALIASES[field]) {
    // First declaration wins, so a shared alias cannot flip fields depending on
    // object iteration order.
    if (!ALIAS_TO_FIELD.has(alias)) ALIAS_TO_FIELD.set(alias, field);
  }
}

/**
 * Fields without which a sheet cannot be interpreted at all.
 * `companyName` / `email` are handled separately — at least ONE is needed.
 */
const REQUIRED_FIELDS: readonly LeadField[] = ["firstEmailSent", "leadStatus"];

export interface HeaderMap {
  /** Canonical field → zero-based column index. */
  readonly columns: ReadonlyMap<LeadField, number>;
  /** Zero-based column index → verbatim header text, for lineage. */
  readonly rawHeaders: readonly string[];
  /** Headers present in the sheet that no field claimed. */
  readonly unmappedHeaders: readonly string[];
  /** Required fields that are absent. Non-empty ⇒ do not trust this sheet. */
  readonly missingRequiredFields: readonly LeadField[];
  /** True when the sheet can be parsed and counted. */
  readonly usable: boolean;
  /** Fields that matched more than one column; first occurrence was used. */
  readonly duplicateFields: readonly LeadField[];
}

export function buildHeaderMap(headerRow: readonly string[]): HeaderMap {
  const columns = new Map<LeadField, number>();
  const unmapped: string[] = [];
  const duplicates: LeadField[] = [];

  headerRow.forEach((rawHeader, index) => {
    const normalized = normalizeHeader(rawHeader);
    if (!normalized) return; // blank spacer column
    const field = ALIAS_TO_FIELD.get(normalized);
    if (!field) {
      unmapped.push(rawHeader);
      return;
    }
    if (columns.has(field)) {
      if (!duplicates.includes(field)) duplicates.push(field);
      return; // keep the leftmost occurrence
    }
    columns.set(field, index);
  });

  const missing = REQUIRED_FIELDS.filter((f) => !columns.has(f));
  const hasIdentity = columns.has("companyName") || columns.has("email");
  if (!hasIdentity) {
    // Reported through the same channel so a caller has one thing to check.
    missing.push("companyName");
  }

  return {
    columns,
    rawHeaders: [...headerRow],
    unmappedHeaders: unmapped,
    missingRequiredFields: missing,
    usable: missing.length === 0,
    duplicateFields: duplicates,
  };
}

/** Read a cell by canonical field. Returns `""` for an absent column. */
export function cell(
  map: HeaderMap,
  row: readonly string[],
  field: LeadField,
): string {
  const index = map.columns.get(field);
  if (index === undefined) return "";
  return row[index] ?? "";
}
