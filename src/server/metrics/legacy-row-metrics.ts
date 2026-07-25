/**
 * Legacy ROW-LEVEL metrics.
 *
 * These count spreadsheet rows using the agreed legacy control definitions.
 * Their only purpose is reconciliation: they let the new system be checked
 * against numbers the business already knows.
 *
 * A row count is NOT an account count. `2 247 rows` and `N accounts` are
 * different quantities and are reported under different names throughout —
 * conflating them is the single easiest way to publish a wrong dashboard.
 *
 * ===========================================================================
 * PHASE 1.1 — the availability funnel is now explicit
 * ===========================================================================
 * Availability used to be a single opaque number, which made a disagreement
 * with the business benchmark impossible to explain. It is now broken into the
 * steps that actually compose it:
 *
 *   rawLeadRows
 *     − contactedRows          (a first e-mail went out)
 *     = uncontactedRows
 *     − invalidRows            (INVALID_LEAD, among the uncontacted)
 *     − blockedRows            (DO_NOT_SEND / DO_NOT_CONTACT, uncontacted)
 *     = availableRows
 *
 * `repliedRows` is deliberately ABSENT from that subtraction. A reply comes
 * from a lead that was already contacted, so it has been removed by
 * `contactedRows` already; subtracting it again would double-count. This was
 * the likely cause of the disputed 2 014 figure.
 */

import type { BrandId, PersonId } from "@/server/domain";
import type { SheetTransformResult, TransformOutput } from "@/server/transform/pipeline";
import { assertSingleImportRun } from "@/server/transform/pipeline";

export interface LegacyRowMetrics {
  /** Every row returned by the API, including blanks and stray note rows. */
  readonly sourceRows: number;
  /** Rows that represent a lead (company name or e-mail present). */
  readonly rawLeadRows: number;
  /** Lead rows whose `First Email SENT?` says SENT. */
  readonly contactedRows: number;
  /** rawLeadRows − contactedRows. Never reduced by replies. */
  readonly uncontactedRows: number;
  /** Lead rows whose `Lead Status` is ANSWERED_FIRST/SECOND/THIRD. */
  readonly repliedRows: number;
  /** Uncontacted lead rows marked INVALID_LEAD. */
  readonly invalidRows: number;
  /** Uncontacted lead rows marked DO_NOT_SEND or DO_NOT_CONTACT. */
  readonly blockedRows: number;
  /** Rows rejected because this account × brand was already seen. */
  readonly duplicateRows: number;
  /** uncontactedRows − invalidRows − blockedRows. */
  readonly availableRows: number;
  /**
   * Clients recorded in the legacy source. Always 0: the spreadsheet has no
   * reliable client field, and a client must never be inferred from a reply or
   * from a meeting.
   */
  readonly recordedClients: 0;
  readonly validationErrorCount: number;
  readonly validationWarningCount: number;
}

const EMPTY: LegacyRowMetrics = {
  sourceRows: 0,
  rawLeadRows: 0,
  contactedRows: 0,
  uncontactedRows: 0,
  repliedRows: 0,
  invalidRows: 0,
  blockedRows: 0,
  duplicateRows: 0,
  availableRows: 0,
  recordedClients: 0,
  validationErrorCount: 0,
  validationWarningCount: 0,
};

export function computeSheetRowMetrics(
  sheet: SheetTransformResult,
  duplicateRows = 0,
): LegacyRowMetrics {
  if (!sheet.usable) return { ...EMPTY };

  let rawLeadRows = 0;
  let contactedRows = 0;
  let repliedRows = 0;
  let invalidRows = 0;
  let blockedRows = 0;
  let errorCount = 0;
  let warningCount = 0;

  for (const row of sheet.parsedRows) {
    errorCount += row.validationErrors.length;
    warningCount += row.validationWarnings.length;
    if (!row.isLeadRow) continue;
    rawLeadRows += 1;
    if (row.isContacted) {
      contactedRows += 1;
    } else {
      // Exclusions are only counted among the UNCONTACTED, so a row can never
      // be removed twice from the funnel.
      if (row.excludedStatus === "INVALID_LEAD") invalidRows += 1;
      else if (row.excludedStatus !== null) blockedRows += 1;
    }
    if (row.answeredStatus) repliedRows += 1;
  }

  const uncontactedRows = rawLeadRows - contactedRows;
  const availableRows = uncontactedRows - invalidRows - blockedRows;

  return {
    sourceRows: sheet.parsedRows.length,
    rawLeadRows,
    contactedRows,
    uncontactedRows,
    repliedRows,
    invalidRows,
    blockedRows,
    duplicateRows,
    availableRows,
    recordedClients: 0,
    validationErrorCount: errorCount,
    validationWarningCount: warningCount,
  };
}

function add(a: LegacyRowMetrics, b: LegacyRowMetrics): LegacyRowMetrics {
  return {
    sourceRows: a.sourceRows + b.sourceRows,
    rawLeadRows: a.rawLeadRows + b.rawLeadRows,
    contactedRows: a.contactedRows + b.contactedRows,
    uncontactedRows: a.uncontactedRows + b.uncontactedRows,
    repliedRows: a.repliedRows + b.repliedRows,
    invalidRows: a.invalidRows + b.invalidRows,
    blockedRows: a.blockedRows + b.blockedRows,
    duplicateRows: a.duplicateRows + b.duplicateRows,
    availableRows: a.availableRows + b.availableRows,
    recordedClients: 0,
    validationErrorCount: a.validationErrorCount + b.validationErrorCount,
    validationWarningCount: a.validationWarningCount + b.validationWarningCount,
  };
}

export interface PerSheetRowMetrics {
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly usable: boolean;
  readonly metrics: LegacyRowMetrics;
}

export interface LegacyRowMetricsReport {
  /** The single import run these figures were computed from. */
  readonly importRunId: string;
  readonly perSheet: readonly PerSheetRowMetrics[];
  readonly perBrand: Readonly<Record<BrandId, LegacyRowMetrics>>;
  readonly total: LegacyRowMetrics;
}

/**
 * @throws MixedSheetInputError when the output spans more than one import run.
 */
export function computeLegacyRowMetrics(output: TransformOutput): LegacyRowMetricsReport {
  const importRunId = assertSingleImportRun(output);

  // Duplicates are detected across sheets by the pipeline, so attribute each
  // one back to the sheet and row it actually occurred on.
  const duplicatesBySheet = new Map<string, number>();
  for (const lead of output.brandLeads) {
    if (!lead.isDuplicate) continue;
    const name = lead.lineage.sheetName;
    duplicatesBySheet.set(name, (duplicatesBySheet.get(name) ?? 0) + 1);
  }

  const perSheet: PerSheetRowMetrics[] = output.sheets.map((sheet) => ({
    sheetName: sheet.sheetName,
    brandId: sheet.brandId,
    ownerId: sheet.ownerId,
    usable: sheet.usable,
    metrics: computeSheetRowMetrics(sheet, duplicatesBySheet.get(sheet.sheetName) ?? 0),
  }));

  // Every brand is present in the report, including brands with no sheets —
  // an explicit zero is information ("we have not started"), a missing key is a
  // hole the UI would have to guess about.
  const perBrand: Record<BrandId, LegacyRowMetrics> = {
    effitex: { ...EMPTY },
    replion: { ...EMPTY },
    eniq: { ...EMPTY },
    speekly: { ...EMPTY },
  };
  let total: LegacyRowMetrics = { ...EMPTY };

  for (const entry of perSheet) {
    perBrand[entry.brandId] = add(perBrand[entry.brandId], entry.metrics);
    total = add(total, entry.metrics);
  }

  return { importRunId, perSheet, perBrand, total };
}
