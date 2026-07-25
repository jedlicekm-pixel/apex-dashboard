import { describe, expect, it } from "vitest";

import {
  buildSentMessageIndex,
  classifyInboundMessage,
  countsAsReplied,
  evaluateAvailability,
  isAvailableLead,
  matchInboundToSent,
  normalizeMessageId,
  parseReferencesHeader,
} from "@/server/domain";

// ---------------------------------------------------------------------------
// availableLead
// ---------------------------------------------------------------------------

describe("availableLead rule", () => {
  const base = { status: "NEW" as const, hasFirstEmailSent: false, isDuplicate: false };

  it("is available when untouched, qualified and unique", () => {
    expect(isAvailableLead(base)).toBe(true);
    expect(evaluateAvailability(base).blockers).toEqual([]);
  });

  it("is not available once a first e-mail was sent", () => {
    const result = evaluateAvailability({ ...base, hasFirstEmailSent: true });
    expect(result.isAvailable).toBe(false);
    expect(result.blockers).toContain("FIRST_EMAIL_ALREADY_SENT");
  });

  it.each(["INVALID_LEAD", "DO_NOT_SEND", "DO_NOT_CONTACT"] as const)(
    "is not available with status %s",
    (status) => {
      const result = evaluateAvailability({ ...base, status });
      expect(result.isAvailable).toBe(false);
      expect(result.blockers).toContain("STATUS_DISQUALIFIED");
    },
  );

  it("is not available when the company x brand pair is a duplicate", () => {
    const result = evaluateAvailability({ ...base, isDuplicate: true });
    expect(result.isAvailable).toBe(false);
    expect(result.blockers).toContain("DUPLICATE_COMPANY_BRAND");
  });

  it("stays available for a lead that merely replied", () => {
    // REPLIED is not a disqualifying status; only the first-email-sent condition
    // takes such a lead out of the available pool.
    expect(evaluateAvailability({ ...base, status: "REPLIED" }).isAvailable).toBe(true);
  });

  it("reports every blocker at once", () => {
    const result = evaluateAvailability({
      status: "DO_NOT_SEND",
      hasFirstEmailSent: true,
      isDuplicate: true,
    });
    expect(result.blockers).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------
// Inbound classification
// ---------------------------------------------------------------------------

describe("inbound classification", () => {
  it("treats a plain human message as a reply", () => {
    const result = classifyInboundMessage({
      from: "jan.novak@decathlon.cz",
      subject: "Re: spolupráce",
    });
    expect(result.classification).toBe("HUMAN_REPLY");
    expect(countsAsReplied(result.classification)).toBe(true);
  });

  it("counts a human refusal as replied", () => {
    const result = classifyInboundMessage({
      from: "jan.novak@decathlon.cz",
      subject: "Re: spolupráce",
    }, "Re: spolupráce");
    expect(result.classification).toBe("HUMAN_REPLY");
    expect(countsAsReplied(result.classification)).toBe(true);
  });

  it("does NOT count an RFC 3834 auto-reply as replied", () => {
    const result = classifyInboundMessage({
      from: "jan.novak@decathlon.cz",
      "Auto-Submitted": "auto-replied",
    });
    expect(result.classification).toBe("AUTO_REPLY");
    expect(countsAsReplied(result.classification)).toBe(false);
  });

  it("ignores Auto-Submitted: no, which means a real message", () => {
    const result = classifyInboundMessage({
      from: "jan.novak@decathlon.cz",
      "Auto-Submitted": "no",
    });
    expect(result.classification).toBe("HUMAN_REPLY");
  });

  it("does NOT count an out-of-office as replied, in Czech or English", () => {
    for (const subject of [
      "Automatická odpověď: mimo kancelář",
      "Out of office until Monday",
      "Jsem mimo, vracím se v pondělí",
    ]) {
      const result = classifyInboundMessage({ from: "a@b.cz" }, subject);
      expect(result.classification).toBe("OUT_OF_OFFICE");
      expect(countsAsReplied(result.classification)).toBe(false);
    }
  });

  it("does NOT count a bounce or a delivery failure as replied", () => {
    const bounce = classifyInboundMessage({ from: "MAILER-DAEMON@mx.example.com" });
    expect(bounce.classification).toBe("BOUNCE");
    expect(countsAsReplied(bounce.classification)).toBe(false);

    const dsn = classifyInboundMessage({
      from: "postmaster@example.com",
      "Content-Type": 'multipart/report; report-type=delivery-status; boundary="x"',
    });
    expect(dsn.classification).toBe("DELIVERY_FAILURE");
    expect(countsAsReplied(dsn.classification)).toBe(false);
  });

  it("treats an empty envelope sender as a bounce", () => {
    const result = classifyInboundMessage({ from: "a@b.cz", "Return-Path": "<>" });
    expect(result.classification).toBe("BOUNCE");
  });

  it("does not count bulk or vendor auto-responder traffic", () => {
    expect(
      classifyInboundMessage({ from: "a@b.cz", Precedence: "bulk" }).classification,
    ).toBe("AUTO_REPLY");
    expect(
      classifyInboundMessage({ from: "a@b.cz", "X-Autoreply": "yes" }).classification,
    ).toBe("AUTO_REPLY");
  });

  it("matches headers case-insensitively", () => {
    expect(
      classifyInboundMessage({ FROM: "a@b.cz", "auto-submitted": "auto-generated" })
        .classification,
    ).toBe("AUTO_REPLY");
  });

  it("never asserts commercial interest — replied is not interested", () => {
    // The classifier has no `INTERESTED` outcome at all. Interest is a separate
    // fact that only a person (or an explicitly labelled classifier) may record.
    const result = classifyInboundMessage({ from: "a@b.cz" }, "Ano, máme zájem!");
    expect(result.classification).toBe("HUMAN_REPLY");
    expect(Object.values(result)).not.toContain("INTERESTED");
  });
});

// ---------------------------------------------------------------------------
// Reply matching
// ---------------------------------------------------------------------------

describe("reply matching", () => {
  const sent = [
    { id: "sent-1", messageId: "abc123@apex.local" },
    { id: "sent-2", messageId: "def456@apex.local" },
  ];
  const index = buildSentMessageIndex(sent);

  it("normalizes a Message-ID by stripping angle brackets", () => {
    expect(normalizeMessageId("  <abc@x>  ")).toBe("abc@x");
    expect(normalizeMessageId("abc@x")).toBe("abc@x");
    expect(normalizeMessageId("")).toBeNull();
    expect(normalizeMessageId(null)).toBeNull();
  });

  it("preserves case, because msg-id is case-sensitive", () => {
    expect(normalizeMessageId("<AbC@x>")).toBe("AbC@x");
  });

  it("matches on In-Reply-To first", () => {
    const result = matchInboundToSent({ inReplyTo: "<abc123@apex.local>" }, index);
    expect(result.matched).toBe(true);
    if (!result.matched) return;
    expect(result.sentMessageId).toBe("sent-1");
    expect(result.strategy).toBe("IN_REPLY_TO");
  });

  it("falls back to References, newest entry first", () => {
    const result = matchInboundToSent(
      { inReplyTo: null, references: "<unknown@x> <def456@apex.local>" },
      index,
    );
    expect(result.matched).toBe(true);
    if (!result.matched) return;
    expect(result.sentMessageId).toBe("sent-2");
    expect(result.strategy).toBe("REFERENCES");
  });

  it("parses a References header into ordered ids", () => {
    expect(parseReferencesHeader("<a@x> <b@x>")).toEqual(["a@x", "b@x"]);
    expect(parseReferencesHeader(null)).toEqual([]);
  });

  it("does not match on subject, sender or timing", () => {
    // No threading headers at all: the only honest answer is "unmatched".
    const result = matchInboundToSent({}, index);
    expect(result.matched).toBe(false);
    if (result.matched) return;
    expect(result.reason).toContain("no In-Reply-To");
  });

  it("reports an unmatched reply rather than guessing the nearest lead", () => {
    const result = matchInboundToSent({ inReplyTo: "<not-ours@elsewhere>" }, index);
    expect(result.matched).toBe(false);
    if (result.matched) return;
    expect(result.reason).toContain("no matching sent Message-ID");
  });

  it("keeps the first mapping for a duplicated Message-ID", () => {
    const duplicated = buildSentMessageIndex([
      { id: "first", messageId: "same@x" },
      { id: "second", messageId: "same@x" },
    ]);
    expect(duplicated.get("same@x")).toBe("first");
  });
});
