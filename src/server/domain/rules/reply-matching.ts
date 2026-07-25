/**
 * Matching an inbound e-mail to the exact outbound message it answers.
 *
 * DESIGN DECISION — headers only, never heuristics:
 * Matching is done on `In-Reply-To` (primary) and `References` (secondary),
 * compared against the `Message-ID` of messages we sent. Subject text, sender
 * address, recipient address and time proximity are deliberately NOT used.
 * Those heuristics attribute the wrong reply to the wrong lead, and once a
 * wrong link exists every metric downstream of it is wrong too. An unmatched
 * reply is reported as unmatched — that is a fixable gap, a wrong match is not.
 */

import type { SentMessageId } from "@/server/domain/entities";

/**
 * Normalize a `Message-ID` for comparison: trim, drop one pair of angle
 * brackets, drop surrounding whitespace.
 *
 * Case is PRESERVED. Per RFC 5322 the id-left part of a msg-id is
 * case-sensitive, so lower-casing could collide two genuinely different ids.
 */
export function normalizeMessageId(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const unwrapped = trimmed.startsWith("<") && trimmed.endsWith(">")
    ? trimmed.slice(1, -1).trim()
    : trimmed;
  return unwrapped || null;
}

/**
 * Split a `References` header into individual message ids, in header order
 * (oldest first, per RFC 5322).
 */
export function parseReferencesHeader(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const ids: string[] = [];
  // Prefer bracketed ids; fall back to whitespace splitting for sloppy senders.
  const bracketed = raw.match(/<[^<>]+>/g);
  const parts = bracketed ?? raw.split(/\s+/);
  for (const part of parts) {
    const id = normalizeMessageId(part);
    if (id) ids.push(id);
  }
  return ids;
}

export const REPLY_MATCH_STRATEGIES = ["IN_REPLY_TO", "REFERENCES", "NONE"] as const;
export type ReplyMatchStrategy = (typeof REPLY_MATCH_STRATEGIES)[number];

export type ReplyMatch =
  | {
      readonly matched: true;
      readonly sentMessageId: SentMessageId;
      readonly strategy: Exclude<ReplyMatchStrategy, "NONE">;
      readonly matchedMessageId: string;
    }
  | {
      readonly matched: false;
      readonly strategy: "NONE";
      readonly reason: string;
    };

export interface InboundHeadersForMatching {
  readonly inReplyTo?: string | null;
  readonly references?: readonly string[] | string | null;
}

/**
 * Index of our outbound mail: normalized `Message-ID` → `SentMessage.id`.
 * Build it once per matching pass rather than querying per candidate.
 */
export type SentMessageIndex = ReadonlyMap<string, SentMessageId>;

export function buildSentMessageIndex(
  sent: readonly { readonly id: SentMessageId; readonly messageId: string }[],
): SentMessageIndex {
  const index = new Map<string, SentMessageId>();
  for (const message of sent) {
    const key = normalizeMessageId(message.messageId);
    // First writer wins: a duplicate Message-ID is a data problem upstream and
    // silently overwriting would make matching depend on iteration order.
    if (key && !index.has(key)) index.set(key, message.id);
  }
  return index;
}

/**
 * Resolve which sent message an inbound message replies to.
 *
 * `References` is walked newest-first: the last entry is the immediate parent,
 * so it is the closest thing to `In-Reply-To` when that header is missing.
 */
export function matchInboundToSent(
  inbound: InboundHeadersForMatching,
  index: SentMessageIndex,
): ReplyMatch {
  const inReplyTo = normalizeMessageId(inbound.inReplyTo ?? null);
  if (inReplyTo) {
    const hit = index.get(inReplyTo);
    if (hit) {
      return {
        matched: true,
        sentMessageId: hit,
        strategy: "IN_REPLY_TO",
        matchedMessageId: inReplyTo,
      };
    }
  }

  const references = Array.isArray(inbound.references)
    ? [...inbound.references]
    : parseReferencesHeader(
        typeof inbound.references === "string" ? inbound.references : null,
      );

  for (let i = references.length - 1; i >= 0; i--) {
    const candidate = normalizeMessageId(references[i]);
    if (!candidate) continue;
    const hit = index.get(candidate);
    if (hit) {
      return {
        matched: true,
        sentMessageId: hit,
        strategy: "REFERENCES",
        matchedMessageId: candidate,
      };
    }
  }

  if (!inReplyTo && references.length === 0) {
    return {
      matched: false,
      strategy: "NONE",
      reason: "no In-Reply-To and no References header",
    };
  }
  return {
    matched: false,
    strategy: "NONE",
    reason: "threading headers present but no matching sent Message-ID",
  };
}
