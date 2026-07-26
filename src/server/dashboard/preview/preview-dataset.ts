/**
 * Deterministic preview dataset — INVENTED NUMBERS, development use only.
 *
 * ===========================================================================
 * THIS IS NOT REAL DATA
 * ===========================================================================
 * Every figure below is made up. It exists so the dashboard can be designed,
 * reviewed and demoed before the live source is wired up. It must never be
 * presented as a measurement, and it is only ever reachable through the
 * explicit `DASHBOARD_PREVIEW_MODE=true` gate.
 *
 * Determinism rules honoured here:
 *   - no randomness,
 *   - no reads of the current clock — the dataset has a fixed "as of" month,
 *   - flow metrics come from a fixed seed table through a fixed algorithm, so
 *     the same input always yields byte-identical output.
 *
 * Consistency is derived, not typed in by hand:
 *   contactedTotal        = sum of the monthly contacted series
 *   uncontactedTotal      = rawLeadRows − contactedTotal
 *   availableBrandLeads   = uncontactedTotal − invalid − blocked − duplicate
 *   clientsWon ≤ meetingsHeld ≤ meetingsBooked ≤ interested ≤ replies ≤ contacted
 *
 * HOW THE FUNNEL IS BUILT — and why not the obvious way.
 * Chaining five rounded stage-to-stage ratios per month destroys the tail: with
 * ~25 contacts in a month, five successive roundings drive meetings and clients
 * to zero and every late-funnel ratio becomes uncomputable. So instead each
 * stage is expressed as a share OF CONTACTED (a non-increasing sequence), the
 * stage total is computed on the lane's 12-month base where the numbers survive,
 * and that total is spread over the months with a deterministic
 * largest-remainder distribution weighted by that month's contacts.
 *
 * Monotonicity is then guaranteed twice over: the ratio sequence is
 * non-increasing, and every month is additionally capped by the stage above it.
 * A violation throws at module load rather than reaching the screen.
 */

import type { BrandId, PersonId } from "@/server/domain";

/** Last month covered by the dataset. Fixed on purpose — never "now". */
export const PREVIEW_AS_OF_MONTH = "2026-06";

/** 12 monthly buckets, oldest first. */
export const PREVIEW_MONTHS: readonly string[] = [
  "2025-07",
  "2025-08",
  "2025-09",
  "2025-10",
  "2025-11",
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
];

/**
 * A half-open span of account indexes, `[from, to)`.
 *
 * ===========================================================================
 * HOW ACCOUNTS GET AN IDENTITY
 * ===========================================================================
 * One business account can be worked by several owners. A per-owner account
 * COUNT cannot express that — summing counts silently counts a shared account
 * once per owner, which is exactly how the old total came out inflated.
 *
 * So each lane owns a span of account indexes inside its brand's account space.
 * Owners who share accounts have OVERLAPPING spans, which gives real set
 * identity: the union is the number of distinct accounts, the sum of lengths is
 * the number of account–owner assignments, and the doubly-covered part is the
 * multi-owner accounts. Deduplication is therefore set arithmetic over stable
 * identities, never a division or an estimate.
 *
 * Spans are compact — nine integer pairs instead of thousands of literal ids —
 * and the account space is scoped PER BRAND, so an index only means something
 * together with its `brandId` (conceptually `effitex:1234`). Cross-brand company
 * identity is a separate concern, handled by the domain layer's Company vs
 * BrandLead split rather than here.
 */
export interface AccountRange {
  readonly from: number;
  readonly to: number;
}

export function rangeLength(range: AccountRange): number {
  return Math.max(0, range.to - range.from);
}

/**
 * Seed row = one outreach lane. `ownerId: null` means the brand has aggregated
 * activity but no assigned outreach owner and no mailbox yet — which is the
 * real situation for Eniq and Speekly. No fake owner names or mailbox addresses
 * are invented for them.
 */
interface PreviewSeedRow {
  readonly brandId: BrandId;
  readonly ownerId: PersonId | null;
  /** Label used when `ownerId` is null. */
  readonly unassignedLabel?: string;
  readonly hasMailbox: boolean;

  /** Monthly first-contact counts, aligned with PREVIEW_MONTHS. */
  readonly contactedByMonth: readonly number[];

  /**
   * Each stage as a share OF CONTACTED, not of the previous stage. The sequence
   * must be non-increasing — that is what makes the funnel monotonic.
   */
  readonly replyShare: number;
  readonly interestShare: number;
  readonly meetingShare: number;
  readonly heldShare: number;
  readonly wonShare: number;
  readonly lostShare: number;

  /** Stock figures. */
  readonly rawLeadRows: number;
  readonly accountRange: AccountRange;
  readonly uniqueEmails: number;
  readonly invalidRows: number;
  readonly blockedRows: number;
  readonly duplicateRows: number;
  readonly reviewItems: number;
}

const SEED: readonly PreviewSeedRow[] = [
  {
    brandId: "replion",
    ownerId: "richtr",
    hasMailbox: true,
    contactedByMonth: [8, 10, 12, 9, 11, 14, 13, 15, 12, 16, 14, 18],
    replyShare: 0.22,
    interestShare: 0.095,
    meetingShare: 0.058,
    heldShare: 0.05,
    wonShare: 0.022,
    lostShare: 0.016,
    rawLeadRows: 420,
    accountRange: { from: 0, to: 388 },
    uniqueEmails: 402,
    invalidRows: 9,
    blockedRows: 5,
    duplicateRows: 14,
    reviewItems: 7,
  },
  {
    brandId: "effitex",
    ownerId: "verner",
    hasMailbox: true,
    contactedByMonth: [20, 24, 22, 26, 28, 25, 30, 32, 29, 34, 31, 36],
    replyShare: 0.15,
    interestShare: 0.06,
    meetingShare: 0.036,
    heldShare: 0.029,
    wonShare: 0.012,
    lostShare: 0.01,
    rawLeadRows: 610,
    accountRange: { from: 0, to: 552 },
    uniqueEmails: 588,
    invalidRows: 14,
    blockedRows: 8,
    duplicateRows: 23,
    reviewItems: 11,
  },
  {
    brandId: "effitex",
    ownerId: "mikeska",
    hasMailbox: true,
    contactedByMonth: [18, 20, 19, 22, 24, 21, 26, 28, 25, 30, 27, 32],
    replyShare: 0.18,
    interestShare: 0.075,
    meetingShare: 0.045,
    heldShare: 0.037,
    wonShare: 0.016,
    lostShare: 0.013,
    rawLeadRows: 545,
    accountRange: { from: 500, to: 998 },
    uniqueEmails: 527,
    invalidRows: 12,
    blockedRows: 6,
    duplicateRows: 19,
    reviewItems: 9,
  },
  {
    brandId: "effitex",
    ownerId: "tomasek",
    hasMailbox: true,
    contactedByMonth: [22, 25, 23, 27, 29, 26, 31, 33, 30, 35, 32, 37],
    replyShare: 0.13,
    interestShare: 0.05,
    meetingShare: 0.029,
    heldShare: 0.023,
    wonShare: 0.009,
    lostShare: 0.008,
    rawLeadRows: 588,
    accountRange: { from: 960, to: 1494 },
    uniqueEmails: 566,
    invalidRows: 13,
    blockedRows: 7,
    duplicateRows: 21,
    reviewItems: 10,
  },
  {
    brandId: "effitex",
    ownerId: "vondracek",
    hasMailbox: true,
    contactedByMonth: [6, 8, 7, 9, 10, 9, 11, 12, 10, 13, 12, 14],
    replyShare: 0.21,
    interestShare: 0.09,
    meetingShare: 0.055,
    heldShare: 0.047,
    wonShare: 0.021,
    lostShare: 0.016,
    rawLeadRows: 232,
    accountRange: { from: 1450, to: 1664 },
    uniqueEmails: 226,
    invalidRows: 5,
    blockedRows: 3,
    duplicateRows: 8,
    reviewItems: 4,
  },
  {
    brandId: "effitex",
    ownerId: "prochazka",
    hasMailbox: true,
    contactedByMonth: [10, 12, 11, 13, 14, 13, 16, 17, 15, 18, 16, 19],
    replyShare: 0.12,
    interestShare: 0.043,
    meetingShare: 0.025,
    heldShare: 0.019,
    wonShare: 0.008,
    lostShare: 0.007,
    rawLeadRows: 356,
    accountRange: { from: 1640, to: 1967 },
    uniqueEmails: 344,
    invalidRows: 8,
    blockedRows: 4,
    duplicateRows: 12,
    reviewItems: 6,
  },
  {
    brandId: "effitex",
    ownerId: "bartak",
    hasMailbox: true,
    contactedByMonth: [12, 14, 13, 15, 17, 15, 18, 20, 17, 21, 19, 22],
    replyShare: 0.16,
    interestShare: 0.065,
    meetingShare: 0.039,
    heldShare: 0.031,
    wonShare: 0.013,
    lostShare: 0.011,
    rawLeadRows: 401,
    accountRange: { from: 1950, to: 2316 },
    uniqueEmails: 389,
    invalidRows: 9,
    blockedRows: 5,
    duplicateRows: 15,
    reviewItems: 7,
  },
  {
    brandId: "eniq",
    ownerId: null,
    unassignedLabel: "Nepřiřazeno (bez outreach mailboxu)",
    hasMailbox: false,
    contactedByMonth: [0, 0, 0, 0, 2, 3, 4, 5, 6, 7, 8, 9],
    replyShare: 0.24,
    interestShare: 0.11,
    meetingShare: 0.068,
    heldShare: 0.06,
    wonShare: 0.028,
    lostShare: 0.02,
    rawLeadRows: 168,
    accountRange: { from: 0, to: 154 },
    uniqueEmails: 162,
    invalidRows: 4,
    blockedRows: 2,
    duplicateRows: 6,
    reviewItems: 3,
  },
  {
    brandId: "speekly",
    ownerId: null,
    unassignedLabel: "Nepřiřazeno (bez outreach mailboxu)",
    hasMailbox: false,
    contactedByMonth: [0, 0, 0, 0, 0, 0, 0, 2, 3, 4, 5, 6],
    replyShare: 0.26,
    interestShare: 0.125,
    meetingShare: 0.08,
    heldShare: 0.07,
    wonShare: 0.032,
    lostShare: 0.022,
    rawLeadRows: 96,
    accountRange: { from: 0, to: 88 },
    uniqueEmails: 93,
    invalidRows: 2,
    blockedRows: 1,
    duplicateRows: 3,
    reviewItems: 2,
  },
];

// ---------------------------------------------------------------------------
// Derived, immutable dataset
// ---------------------------------------------------------------------------

export interface PreviewMonthlyFlow {
  readonly month: string;
  readonly contacted: number;
  readonly replies: number;
  readonly interested: number;
  readonly meetingsBooked: number;
  readonly meetingsHeld: number;
  readonly clientsWon: number;
  readonly clientsLost: number;
}

export interface PreviewLane {
  readonly brandId: BrandId;
  readonly ownerId: PersonId | null;
  readonly unassignedLabel: string | null;
  readonly hasMailbox: boolean;
  /** Half-open account index range inside this brand's account space. */
  readonly accountRange: AccountRange;
  readonly monthly: readonly PreviewMonthlyFlow[];
  readonly stock: {
    readonly rawLeadRows: number;
    readonly assignedAccounts: number;
    readonly uniqueEmails: number;
    readonly contactedTotal: number;
    readonly uncontactedTotal: number;
    readonly invalidRows: number;
    readonly blockedRows: number;
    readonly duplicateRows: number;
    readonly availableBrandLeads: number;
    readonly reviewItems: number;
  };
}

/**
 * Spread `total` across `weights` using the largest-remainder method.
 *
 * Fully deterministic: floors first, then hands the remainder to the largest
 * fractional parts, breaking ties by index so the result never depends on sort
 * stability.
 */
function distribute(total: number, weights: readonly number[]): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || weightSum <= 0) return weights.map(() => 0);

  const exact = weights.map((w) => (w / weightSum) * total);
  const out = exact.map((value) => Math.floor(value));
  let remainder = total - out.reduce((a, b) => a + b, 0);

  const byFraction = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let i = 0; i < byFraction.length && remainder > 0; i++) {
    out[byFraction[i]!.index]! += 1;
    remainder -= 1;
  }
  return out;
}

/** Build one lane and verify its invariants. */
function buildLane(seed: PreviewSeedRow): PreviewLane {
  const contacted = [...seed.contactedByMonth];
  const contactedTotal = contacted.reduce((a, b) => a + b, 0);

  const shares = [
    seed.replyShare,
    seed.interestShare,
    seed.meetingShare,
    seed.heldShare,
    seed.wonShare,
  ];
  for (let i = 1; i < shares.length; i++) {
    if (shares[i]! > shares[i - 1]!) {
      throw new Error(
        `Preview seed for ${seed.brandId}/${seed.ownerId ?? "unassigned"} has a ` +
          `non-monotonic share sequence at position ${i}.`,
      );
    }
  }

  // Stage totals on the 12-month base, then spread over the months.
  const spread = (share: number) =>
    distribute(Math.round(contactedTotal * share), contacted);

  const replies = spread(seed.replyShare);
  const interested = spread(seed.interestShare);
  const meetingsBooked = spread(seed.meetingShare);
  const meetingsHeld = spread(seed.heldShare);
  const clientsWon = spread(seed.wonShare);
  const clientsLost = spread(seed.lostShare);

  const monthly: PreviewMonthlyFlow[] = PREVIEW_MONTHS.map((month, i) => {
    // Belt and braces: cap each stage by the one above it, month by month.
    const c = contacted[i] ?? 0;
    const r = Math.min(replies[i] ?? 0, c);
    const int = Math.min(interested[i] ?? 0, r);
    const booked = Math.min(meetingsBooked[i] ?? 0, int);
    const held = Math.min(meetingsHeld[i] ?? 0, booked);
    const won = Math.min(clientsWon[i] ?? 0, held);
    const lost = Math.min(clientsLost[i] ?? 0, Math.max(0, held - won));
    return {
      month,
      contacted: c,
      replies: r,
      interested: int,
      meetingsBooked: booked,
      meetingsHeld: held,
      clientsWon: won,
      clientsLost: lost,
    };
  });

  for (const m of monthly) {
    const chain = [
      m.contacted,
      m.replies,
      m.interested,
      m.meetingsBooked,
      m.meetingsHeld,
      m.clientsWon,
    ];
    for (let i = 1; i < chain.length; i++) {
      if (chain[i]! > chain[i - 1]!) {
        throw new Error(
          `Preview lane ${seed.brandId}/${seed.ownerId ?? "unassigned"} produced a ` +
            `non-monotonic funnel in ${m.month}.`,
        );
      }
    }
  }

  const uncontactedTotal = seed.rawLeadRows - contactedTotal;
  const availableBrandLeads =
    uncontactedTotal - seed.invalidRows - seed.blockedRows - seed.duplicateRows;

  // A negative pool would mean the seed table is internally broken; fail loudly
  // at module load rather than shipping a nonsensical dashboard.
  if (uncontactedTotal < 0 || availableBrandLeads < 0) {
    throw new Error(
      `Preview seed for ${seed.brandId}/${seed.ownerId ?? "unassigned"} is ` +
        `inconsistent: rawLeadRows=${seed.rawLeadRows}, contacted=${contactedTotal}, ` +
        `available=${availableBrandLeads}`,
    );
  }

  return {
    brandId: seed.brandId,
    ownerId: seed.ownerId,
    unassignedLabel: seed.unassignedLabel ?? null,
    hasMailbox: seed.hasMailbox,
    accountRange: seed.accountRange,
    monthly,
    stock: {
      rawLeadRows: seed.rawLeadRows,
      assignedAccounts: rangeLength(seed.accountRange),
      uniqueEmails: seed.uniqueEmails,
      contactedTotal,
      uncontactedTotal,
      invalidRows: seed.invalidRows,
      blockedRows: seed.blockedRows,
      duplicateRows: seed.duplicateRows,
      availableBrandLeads,
      reviewItems: seed.reviewItems,
    },
  };
}

/** The whole preview dataset. Frozen so nothing can mutate it at runtime. */
export const PREVIEW_LANES: readonly PreviewLane[] = Object.freeze(SEED.map(buildLane));

/** Simulated import run shown in the header. Never an actual import. */
export const PREVIEW_IMPORT_RUN = Object.freeze({
  id: "preview-import-run-0001",
  status: "COMPLETED" as const,
  startedAt: "2026-06-30T05:12:04.000Z",
  completedAt: "2026-06-30T05:12:41.000Z",
  spreadsheetId: "PREVIEW-SPREADSHEET-NOT-A-REAL-ID",
  transformRulesVersion: "1.1.0",
  fetchedRows: PREVIEW_LANES.reduce((sum, l) => sum + l.stock.rawLeadRows, 0),
  validRows: PREVIEW_LANES.reduce(
    (sum, l) => sum + l.stock.rawLeadRows - l.stock.invalidRows,
    0,
  ),
  rejectedRows: PREVIEW_LANES.reduce((sum, l) => sum + l.stock.invalidRows, 0),
  ambiguousRows: PREVIEW_LANES.reduce((sum, l) => sum + l.stock.reviewItems, 0),
  error: null,
  isSimulated: true,
});
