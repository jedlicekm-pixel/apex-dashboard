/**
 * Legacy ROW-LEVEL metrics.
 *
 * These count spreadsheet rows using the agreed legacy control definitions.
 * Their only purpose is reconciliation: they let the new system be checked
 * against numbers the business already knows.
 *
 * A row count is NOT a company count. `2 247 rows` and `N unique companies` are
 * different quantities and are reported under different names throughout —
 * conflating them is the single easiest way to publish a wrong dashboard.
 */

import type { BrandId, PersonId } from "@/server/domain";
import type { SheetTransformResult, TransformOutput } from "@/server/transform/pipeline";

export interface LegacyRowMetrics {
  /** Every row returned by the API, including blanks and the odd note row. */
  readonly sourceRows: number;
  /** Rows that represent a lead (company name or e-mail present). */
  readonly leadRows: number;
  /** Lead rows whose `First Email SENT?` says SENT. */
  readonly contactedRows: number;
  /** Lead rows whose `Lead Status` is ANSWERED_FIRST/SECOND/THIRD. */
  readonly repliedRows: number;
  /** Lead rows excluded by INVALID_LEAD / DO_NOT_SEND / DO_NOT_CONTACT. */
  readonly excludedRows: number;
  /** Lead rows that are neither contacted nor excluded. */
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
  leadRows: 0,
  contactedRows: 0,
  repliedRows: 0,
  excludedRows: 0,
  availableRows: 0,
  recordedClients: 0,
  validationErrorCount: 0,
  validationWarningCount: 0,
};

export function computeSheetRowMetrics(sheet: SheetTransformResult): LegacyRowMetrics {
  if (!sheet.usable) return { ...EMPTY };

  let leadRows = 0;
  let contactedRows = 0;
  let repliedRows = 0;
  let excludedRows = 0;
  let availableRows = 0;
  let errorCount = 0;
  let warningCount = 0;

  for (const row of sheet.parsedRows) {
    errorCount += row.validationErrors.length;
    warningCount += row.validationWarnings.length;
    if (!row.isLeadRow) continue;
    leadRows += 1;
    if (row.isContacted) contactedRows += 1;
    if (row.answeredStatus) repliedRows += 1;
    if (row.excludedStatus) excludedRows += 1;
    if (row.isAvailableRow) availableRows += 1;
  }

  return {
    sourceRows: sheet.parsedRows.length,
    leadRows,
    contactedRows,
    repliedRows,
    excludedRows,
    availableRows,
    recordedClients: 0,
    validationErrorCount: errorCount,
    validationWarningCount: warningCount,
  };
}

function add(a: LegacyRowMetrics, b: LegacyRowMetrics): LegacyRowMetrics {
  return {
    sourceRows: a.sourceRows + b.sourceRows,
    leadRows: a.leadRows + b.leadRows,
    contactedRows: a.contactedRows + b.contactedRows,
    repliedRows: a.repliedRows + b.repliedRows,
    excludedRows: a.excludedRows + b.excludedRows,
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
  readonly perSheet: readonly PerSheetRowMetrics[];
  readonly perBrand: Readonly<Record<BrandId, LegacyRowMetrics>>;
  readonly total: LegacyRowMetrics;
}

export function computeLegacyRowMetrics(output: TransformOutput): LegacyRowMetricsReport {
  const perSheet: PerSheetRowMetrics[] = output.sheets.map((sheet) => ({
    sheetName: sheet.sheetName,
    brandId: sheet.brandId,
    ownerId: sheet.ownerId,
    usable: sheet.usable,
    metrics: computeSheetRowMetrics(sheet),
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

  return { perSheet, perBrand, total };
}
