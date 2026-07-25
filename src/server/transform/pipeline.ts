/**
 * Transformation pipeline: parsed spreadsheet rows → normalized domain
 * candidates + full lineage, scoped to exactly one import run.
 *
 * "Candidate" is deliberate. Phase 1 produces read-only DTOs and writes nothing
 * to any store. Nothing here performs a backfill, a migration or a Sheets write.
 *
 * Missing information is never invented. A value that is not in the source
 * becomes `null` and, where it matters, a validation warning.
 */

import type {
  BrandId,
  BrandLeadStatus,
  EventSource,
  ImportRunCounts,
  ImportRunId,
  LeadEventType,
  PersonId,
  SheetSourceRow,
} from "@/server/domain";
import { evaluateAvailability, type AvailabilityResult } from "@/server/domain";
import type { LegacyAnsweredStatus } from "@/server/domain/enums";
import { normalizeEmail } from "@/server/lib/text";
import type { HeaderMap } from "@/server/sheets/header-map";
import {
  padRow,
  parseLegacyRow,
  type ParsedLegacyRow,
} from "@/server/sheets/legacy-row-parser";
import {
  deriveAccountIdentity,
  IdentityRegistry,
  type DedupeReviewItem,
  type IdentitySignal,
} from "@/server/transform/dedupe";

/**
 * Version of the transformation + deduplication rules.
 *
 * Bumped in Phase 1.1: account identity now requires a domain AND a name, so
 * runs produced by 1.0.0 are NOT comparable with later ones. The version is
 * stored on every ImportRun so a comparison across incompatible rules is
 * visible instead of silently wrong.
 */
export const TRANSFORM_RULES_VERSION = "1.1.0";

// ---------------------------------------------------------------------------
// Candidate DTOs
// ---------------------------------------------------------------------------

export interface CompanyCandidate {
  readonly identityKey: string;
  readonly displayName: string;
  readonly normalizedName: string;
  readonly website: string | null;
  readonly primaryDomain: string | null;
  /** Shared-organisation grouping key. Groups, never merges. */
  readonly organizationDomain: string | null;
  readonly identitySignal: IdentitySignal;
  /** True only when the identity was strong enough to merge rows. */
  readonly canAutoMerge: boolean;
  /** Sheets that contributed rows to this account. */
  readonly sourceSheets: readonly string[];
}

export interface ContactCandidate {
  readonly companyIdentityKey: string;
  readonly email: string | null;
  readonly normalizedEmail: string | null;
  readonly phone: string | null;
  /** Legacy sheets carry no person names, so these are honestly null. */
  readonly firstName: null;
  readonly lastName: null;
  readonly jobTitle: null;
}

export interface BrandLeadCandidate {
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly companyIdentityKey: string;
  readonly primaryContactEmail: string | null;
  /** Projected domain status. See `mapLegacyStatus` for why REPLIED is absent. */
  readonly status: BrandLeadStatus;
  /**
   * The legacy `ANSWERED_*` value, kept as-is. NOT promoted to a domain
   * `REPLIED` fact — that requires a header-matched, human-classified inbound
   * message, which the spreadsheet does not contain.
   */
  readonly legacyAnsweredStatus: LegacyAnsweredStatus | null;
  readonly hasFirstEmailSent: boolean;
  readonly isDuplicate: boolean;
  readonly availability: AvailabilityResult;
  readonly source: string;
  readonly lineage: SheetSourceRow;
}

/**
 * A business fact the source *suggests*. Never written by Phase 1.
 *
 * `confidence` records whether the fact is deterministic from the source or
 * whether a human must confirm it before it may become an event.
 */
export interface LeadEventCandidate {
  readonly type: LeadEventType;
  readonly brandId: BrandId;
  readonly companyIdentityKey: string;
  readonly source: EventSource;
  readonly occurredAt: string | null;
  readonly confidence: "DETERMINISTIC" | "NEEDS_REVIEW";
  readonly rationale: string;
  readonly lineage: SheetSourceRow;
}

// ---------------------------------------------------------------------------
// Legacy status projection
// ---------------------------------------------------------------------------

/**
 * Project a legacy row onto a domain `BrandLeadStatus`.
 *
 * DELIBERATE OMISSION: an `ANSWERED_*` row is NOT mapped to `REPLIED`. The
 * domain definition of `replied` is "a human wrote back", established by
 * matching an inbound `In-Reply-To` to one of our `Message-ID`s and classifying
 * the message. The legacy flag was maintained by hand and cannot distinguish a
 * human reply from an auto-responder or a bounce. Promoting it here would bake
 * an unverifiable number into the new model, so the flag is preserved separately
 * and left for Phase 2 to confirm.
 */
export function mapLegacyStatus(row: ParsedLegacyRow): BrandLeadStatus {
  if (row.excludedStatus === "INVALID_LEAD") return "INVALID_LEAD";
  if (row.excludedStatus === "DO_NOT_SEND") return "DO_NOT_SEND";
  if (row.excludedStatus === "DO_NOT_CONTACT") return "DO_NOT_CONTACT";
  if (row.isContacted) return "CONTACTED";
  return "NEW";
}

// ---------------------------------------------------------------------------
// Input / output
// ---------------------------------------------------------------------------

export interface SheetInput {
  /** Every input of one transform call must carry the SAME import run id. */
  readonly importRunId: ImportRunId;
  readonly spreadsheetId: string;
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly headerMap: HeaderMap;
  /** Data rows only — the header row must already be removed. */
  readonly rows: readonly (readonly string[])[];
  /** 1-based sheet row number of `rows[0]`. Normally 2 (header is row 1). */
  readonly firstDataRowNumber: number;
  readonly fetchedAt: string;
}

export interface SheetTransformResult {
  readonly sheetName: string;
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly usable: boolean;
  readonly missingRequiredFields: readonly string[];
  readonly unmappedHeaders: readonly string[];
  readonly parsedRows: readonly ParsedLegacyRow[];
}

export interface TransformOutput {
  /** The single import run every row in this output belongs to. */
  readonly importRunId: ImportRunId;
  readonly transformRulesVersion: string;
  readonly sheets: readonly SheetTransformResult[];
  readonly companies: readonly CompanyCandidate[];
  readonly contacts: readonly ContactCandidate[];
  readonly brandLeads: readonly BrandLeadCandidate[];
  readonly eventCandidates: readonly LeadEventCandidate[];
  readonly dedupeReview: readonly DedupeReviewItem[];
  /** Rows dropped as a duplicate (companyIdentityKey × brand seen before). */
  readonly duplicateRowCount: number;
  readonly uniqueNormalizedEmails: number;
  /** Distinct shared-organisation domains across all accounts. */
  readonly organizationDomainCount: number;
  /** Counts for the ImportRun record. */
  readonly counts: ImportRunCounts;
}

/** Thrown when a single transform call is given rows from several runs. */
export class MixedSheetInputError extends Error {
  constructor(ids: readonly string[]) {
    super(
      `transformSheets received inputs from ${ids.length} different import runs ` +
        `(${ids.join(", ")}). One transform call = one snapshot.`,
    );
    this.name = "MixedSheetInputError";
  }
}

/**
 * Guard used by the metric layer: every lineage row must share one run id.
 * @throws MixedSheetInputError
 */
export function assertSingleImportRun(output: TransformOutput): ImportRunId {
  const ids = new Set<ImportRunId>([output.importRunId]);
  for (const sheet of output.sheets) {
    for (const row of sheet.parsedRows) ids.add(row.lineage.importRunId);
  }
  if (ids.size > 1) throw new MixedSheetInputError([...ids]);
  return output.importRunId;
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export function transformSheets(inputs: readonly SheetInput[]): TransformOutput {
  const runIds = new Set(inputs.map((i) => i.importRunId));
  if (runIds.size > 1) throw new MixedSheetInputError([...runIds]);
  const importRunId = inputs[0]?.importRunId ?? "";

  const registry = new IdentityRegistry();
  const sheets: SheetTransformResult[] = [];

  const companyByKey = new Map<string, { candidate: CompanyCandidate; sheets: Set<string> }>();
  const contactByEmail = new Map<string, ContactCandidate>();
  const brandLeads: BrandLeadCandidate[] = [];
  const eventCandidates: LeadEventCandidate[] = [];
  const seenBrandCompany = new Set<string>();
  const uniqueEmails = new Set<string>();
  let duplicateRowCount = 0;
  let fetchedRows = 0;
  let validRows = 0;
  let rejectedRows = 0;
  let ambiguousRows = 0;

  for (const input of inputs) {
    const parsedRows: ParsedLegacyRow[] = [];
    fetchedRows += input.rows.length;

    // An unusable header map means we cannot know which column is which. Parsing
    // anyway would produce confident nonsense, so the sheet is reported and
    // skipped instead.
    if (!input.headerMap.usable) {
      rejectedRows += input.rows.length;
      sheets.push({
        sheetName: input.sheetName,
        brandId: input.brandId,
        ownerId: input.ownerId,
        usable: false,
        missingRequiredFields: input.headerMap.missingRequiredFields,
        unmappedHeaders: input.headerMap.unmappedHeaders,
        parsedRows: [],
      });
      continue;
    }

    const width = input.headerMap.rawHeaders.length;

    input.rows.forEach((rawRow, index) => {
      const rowNumber = input.firstDataRowNumber + index;
      const row = padRow(rawRow, width);
      const parsed = parseLegacyRow(row, rowNumber, {
        importRunId,
        spreadsheetId: input.spreadsheetId,
        sheetName: input.sheetName,
        brandId: input.brandId,
        ownerId: input.ownerId,
        fetchedAt: input.fetchedAt,
        headerMap: input.headerMap,
      });
      parsedRows.push(parsed);

      if (!parsed.isLeadRow || parsed.validationErrors.length > 0) {
        rejectedRows += 1;
        if (!parsed.isLeadRow) return;
      } else {
        validRows += 1;
      }

      // --- account identity ------------------------------------------------
      const identity = deriveAccountIdentity({
        companyName: parsed.companyName,
        email: parsed.email,
        website: parsed.website,
        sheetName: input.sheetName,
        rowNumber,
      });
      if (!identity.canAutoMerge) ambiguousRows += 1;

      const label = parsed.companyName || parsed.email || `row ${rowNumber}`;
      registry.register(identity, {
        sheetName: input.sheetName,
        rowNumber,
        label,
      });

      const existingCompany = companyByKey.get(identity.key);
      if (existingCompany) {
        existingCompany.sheets.add(input.sheetName);
      } else {
        companyByKey.set(identity.key, {
          sheets: new Set([input.sheetName]),
          candidate: {
            identityKey: identity.key,
            displayName: parsed.companyName || identity.normalizedName || label,
            normalizedName: identity.normalizedName,
            website: parsed.website || null,
            primaryDomain: identity.domain,
            organizationDomain: identity.organizationDomain,
            identitySignal: identity.signal,
            canAutoMerge: identity.canAutoMerge,
            sourceSheets: [],
          },
        });
      }

      // --- contact ---------------------------------------------------------
      const normalizedEmail = normalizeEmail(parsed.email);
      if (normalizedEmail) {
        uniqueEmails.add(normalizedEmail);
        // One contact per e-mail, attached to the account — NOT duplicated per
        // brand, so several brands working the same firm share the contact.
        if (!contactByEmail.has(normalizedEmail)) {
          contactByEmail.set(normalizedEmail, {
            companyIdentityKey: identity.key,
            email: parsed.email,
            normalizedEmail,
            phone: parsed.phone || null,
            firstName: null,
            lastName: null,
            jobTitle: null,
          });
        }
      }

      // --- brand lead ------------------------------------------------------
      const brandCompanyKey = `${input.brandId}::${identity.key}`;
      const isDuplicate = seenBrandCompany.has(brandCompanyKey);
      if (isDuplicate) duplicateRowCount += 1;
      else seenBrandCompany.add(brandCompanyKey);

      const status = mapLegacyStatus(parsed);
      const availability = evaluateAvailability({
        status,
        hasFirstEmailSent: parsed.isContacted,
        isDuplicate,
      });

      brandLeads.push({
        brandId: input.brandId,
        ownerId: input.ownerId,
        companyIdentityKey: identity.key,
        primaryContactEmail: normalizedEmail,
        status,
        legacyAnsweredStatus: parsed.answeredStatus,
        hasFirstEmailSent: parsed.isContacted,
        isDuplicate,
        availability,
        source: `sheets:${input.sheetName}`,
        lineage: parsed.lineage,
      });

      // --- candidate events (never written in Phase 1) ---------------------
      eventCandidates.push({
        type: "IMPORTED",
        brandId: input.brandId,
        companyIdentityKey: identity.key,
        source: "SHEETS_IMPORT",
        occurredAt: null,
        confidence: "DETERMINISTIC",
        rationale: "row exists in the legacy spreadsheet",
        lineage: parsed.lineage,
      });
      if (parsed.isContacted) {
        eventCandidates.push({
          type: "CONTACTED",
          brandId: input.brandId,
          companyIdentityKey: identity.key,
          source: "SHEETS_IMPORT",
          // The sheet has a "Sent At" column but its format is unvalidated, so
          // no timestamp is asserted here.
          occurredAt: null,
          confidence: "DETERMINISTIC",
          rationale: "First Email SENT? is marked SENT",
          lineage: parsed.lineage,
        });
      }
      if (parsed.answeredStatus) {
        eventCandidates.push({
          type: "REPLIED",
          brandId: input.brandId,
          companyIdentityKey: identity.key,
          source: "SHEETS_IMPORT",
          occurredAt: null,
          confidence: "NEEDS_REVIEW",
          rationale:
            `Lead Status is ${parsed.answeredStatus}, but the source cannot show ` +
            `whether a human replied — needs an In-Reply-To matched inbound message`,
          lineage: parsed.lineage,
        });
      }
    });

    sheets.push({
      sheetName: input.sheetName,
      brandId: input.brandId,
      ownerId: input.ownerId,
      usable: true,
      missingRequiredFields: [],
      unmappedHeaders: input.headerMap.unmappedHeaders,
      parsedRows,
    });
  }

  const companies: CompanyCandidate[] = [...companyByKey.values()].map((entry) => ({
    ...entry.candidate,
    sourceSheets: [...entry.sheets],
  }));

  return {
    importRunId,
    transformRulesVersion: TRANSFORM_RULES_VERSION,
    sheets,
    companies,
    contacts: [...contactByEmail.values()],
    brandLeads,
    eventCandidates,
    dedupeReview: registry.reviewItems,
    duplicateRowCount,
    uniqueNormalizedEmails: uniqueEmails.size,
    organizationDomainCount: registry.organizationDomainCount,
    counts: { fetchedRows, validRows, rejectedRows, ambiguousRows },
  };
}
