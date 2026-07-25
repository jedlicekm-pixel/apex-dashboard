/**
 * Inbound e-mail classification.
 *
 * Purpose: decide whether an inbound message is a real human reply. Only
 * `HUMAN_REPLY` may ever be counted towards the `replied` metric.
 *
 * DESIGN DECISION — bias towards NOT counting:
 * Every ambiguous signal resolves away from `HUMAN_REPLY`. Over-counting
 * replies inflates the headline number the business steers by, which is the
 * expensive failure; under-counting is visible and correctable. Automatic
 * traffic is not discarded either — it gets its own classification so bounce
 * and out-of-office volumes stay measurable.
 *
 * IMPORTANT: `HUMAN_REPLY` says a human wrote back. It says NOTHING about
 * sentiment. A flat refusal is still a reply. Commercial interest is a separate
 * fact (`INTERESTED`) that only a human or an explicitly-labelled classifier
 * may assert — it is never inferred here.
 */

import type { InboundClassification } from "@/server/domain/enums";
import { foldDiacritics } from "@/server/lib/text";

/**
 * The subset of RFC 5322 / RFC 3834 headers the classifier reads.
 * Keys are matched case-insensitively by `classifyInboundMessage`.
 */
export type EmailHeaders = Readonly<Record<string, string | undefined>>;

export interface ClassificationResult {
  readonly classification: InboundClassification;
  /** Machine-readable reason, useful for auditing a surprising number. */
  readonly reason: string;
}

/** Case-insensitive header lookup. */
function header(headers: EmailHeaders, name: string): string | null {
  const wanted = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === wanted) {
      const value = headers[key];
      return value === undefined ? null : value;
    }
  }
  return null;
}

function normalized(value: string | null): string {
  return (value ?? "").trim().toLowerCase();
}

/** Out-of-office subject markers, Czech and English. */
const OUT_OF_OFFICE_SUBJECT_PATTERNS: readonly RegExp[] = [
  /\bout of (the )?office\b/,
  /\bautomatic(ka)? (reply|odpoved)\b/,
  /\bautomaticka odpoved\b/,
  /\bmimo kancelar\b/,
  /\bnepritomnost\b/,
  /\bjsem mimo\b/,
  /\bdovolen[ae]\b/,
  /\bon vacation\b/,
  /\bon holiday\b/,
  /\babwesenheit\b/,
];

const BOUNCE_SUBJECT_PATTERNS: readonly RegExp[] = [
  /\bundeliverable\b/,
  /\bundelivered mail\b/,
  /\bdelivery status notification\b/,
  /\bdelivery has failed\b/,
  /\bmail delivery failed\b/,
  /\breturned mail\b/,
  /\bnedorucen/,
  /\bnelze dorucit\b/,
];

const DAEMON_ADDRESS_PATTERNS: readonly RegExp[] = [
  /^mailer-daemon@/,
  /^postmaster@/,
  /^no-?reply@/,
  /^nobody@/,
];

/**
 * Classify an inbound message from its headers (and optionally its subject).
 *
 * Order matters: hard delivery failures are checked before auto-replies,
 * because a bounce often also carries auto-submitted markers.
 */
export function classifyInboundMessage(
  headers: EmailHeaders,
  subject?: string | null,
): ClassificationResult {
  const subjectFolded = foldDiacritics(subject ?? header(headers, "subject") ?? "");
  const from = normalized(header(headers, "from"));

  // --- 1. Hard delivery failure / bounce -----------------------------------
  const contentType = normalized(header(headers, "content-type"));
  if (contentType.includes("report-type=delivery-status")) {
    return {
      classification: "DELIVERY_FAILURE",
      reason: "content-type report-type=delivery-status",
    };
  }
  if (header(headers, "x-failed-recipients") !== null) {
    return { classification: "DELIVERY_FAILURE", reason: "x-failed-recipients present" };
  }
  const returnPath = normalized(header(headers, "return-path"));
  if (returnPath === "<>" || returnPath === "") {
    // An empty envelope sender is the RFC 3464 marker for a bounce. Only treat
    // it as such when Return-Path was actually present but empty.
    if (header(headers, "return-path") !== null) {
      return { classification: "BOUNCE", reason: "null return-path (RFC 3464)" };
    }
  }
  if (DAEMON_ADDRESS_PATTERNS.some((p) => p.test(from.replace(/^.*</, "")))) {
    return { classification: "BOUNCE", reason: "system sender address" };
  }
  if (BOUNCE_SUBJECT_PATTERNS.some((p) => p.test(subjectFolded))) {
    return { classification: "BOUNCE", reason: "bounce subject pattern" };
  }

  // --- 2. Explicit auto-response headers (RFC 3834) ------------------------
  const autoSubmitted = normalized(header(headers, "auto-submitted"));
  const hasAutoSubmitted = autoSubmitted !== "" && autoSubmitted !== "no";
  const hasVendorAutoHeader =
    header(headers, "x-autoreply") !== null ||
    header(headers, "x-autorespond") !== null ||
    header(headers, "x-auto-response-suppress") !== null;
  const precedence = normalized(header(headers, "precedence"));
  const hasBulkPrecedence = ["auto_reply", "bulk", "junk", "list"].includes(precedence);

  const looksOutOfOffice = OUT_OF_OFFICE_SUBJECT_PATTERNS.some((p) =>
    p.test(subjectFolded),
  );

  if (looksOutOfOffice) {
    // A recognisable out-of-office subject is a strong enough signal on its own.
    // Erring here excludes a reply from `replied`, which is the safe direction.
    return { classification: "OUT_OF_OFFICE", reason: "out-of-office subject pattern" };
  }
  if (hasAutoSubmitted) {
    return {
      classification: "AUTO_REPLY",
      reason: `auto-submitted: ${autoSubmitted}`,
    };
  }
  if (hasVendorAutoHeader) {
    return { classification: "AUTO_REPLY", reason: "vendor auto-reply header" };
  }
  if (hasBulkPrecedence) {
    return { classification: "AUTO_REPLY", reason: `precedence: ${precedence}` };
  }

  // --- 3. Anything left that a human plausibly typed -----------------------
  if (from === "") {
    return { classification: "UNKNOWN", reason: "no From header" };
  }
  return { classification: "HUMAN_REPLY", reason: "no automatic markers found" };
}

/** True only for a genuine human reply. This is the `replied` gate. */
export function countsAsReplied(classification: InboundClassification): boolean {
  return classification === "HUMAN_REPLY";
}
