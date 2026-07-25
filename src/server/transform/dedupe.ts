/**
 * Company identity and deduplication.
 *
 * DESIGN DECISION — deterministic signals only, and never a destructive merge:
 * Merging two companies that are actually different silently destroys two
 * distinct opportunities and is very hard to detect afterwards. Keeping a
 * duplicate, by contrast, is visible and cheap to fix. So this module merges
 * ONLY on signals that cannot reasonably be wrong, and routes everything else
 * to a manual review list.
 *
 * Signal strength, strongest first:
 *   1. website domain          decathlon.cz  — a shared registrable host is
 *                              near-conclusive evidence of one organisation
 *   2. corporate e-mail domain  @decathlon.cz — same reasoning; free providers
 *                              (gmail, seznam, …) are excluded because
 *                              info@gmail.com identifies nobody
 *   3. normalized company name  "decathlon"   — used as an identity only when no
 *                              domain signal exists at all; a name COLLISION
 *                              between rows that both have domains is treated as
 *                              ambiguous, never merged
 *
 * When no signal at all is available the row gets a per-row unique key, so it
 * can never accidentally merge with anything.
 */

import {
  emailDomain,
  isFreeEmailDomain,
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from "@/server/lib/text";

export const IDENTITY_SIGNALS = [
  "WEBSITE_DOMAIN",
  "EMAIL_DOMAIN",
  "COMPANY_NAME",
  "ROW_FALLBACK",
] as const;

export type IdentitySignal = (typeof IDENTITY_SIGNALS)[number];

export interface CompanyIdentity {
  /** Deterministic key used to group rows into one company. */
  readonly key: string;
  readonly signal: IdentitySignal;
  readonly normalizedName: string;
  readonly domain: string | null;
}

export interface IdentityInput {
  readonly companyName: string;
  readonly email: string;
  readonly website: string;
  /** Used only for the unique fallback key. */
  readonly sheetName: string;
  readonly rowNumber: number;
}

/**
 * Derive the company identity for a parsed row.
 *
 * The returned `key` is what the pipeline groups on. Its prefix records which
 * signal produced it, so a reviewer can see *why* two rows were merged.
 */
export function deriveCompanyIdentity(input: IdentityInput): CompanyIdentity {
  const normalizedName = normalizeCompanyName(input.companyName);
  const websiteDomain = normalizeDomain(input.website);
  if (websiteDomain) {
    return {
      key: `domain:${websiteDomain}`,
      signal: "WEBSITE_DOMAIN",
      normalizedName,
      domain: websiteDomain,
    };
  }

  const mailDomain = emailDomain(input.email);
  if (mailDomain && !isFreeEmailDomain(mailDomain)) {
    return {
      key: `domain:${mailDomain}`,
      signal: "EMAIL_DOMAIN",
      normalizedName,
      domain: mailDomain,
    };
  }

  if (normalizedName) {
    return {
      key: `name:${normalizedName}`,
      signal: "COMPANY_NAME",
      normalizedName,
      domain: null,
    };
  }

  // Nothing usable: a free-provider e-mail with no company name, or an almost
  // empty row. Unique per row so it cannot merge with anything.
  const email = normalizeEmail(input.email);
  if (email) {
    return {
      key: `email:${email}`,
      signal: "ROW_FALLBACK",
      normalizedName: "",
      domain: null,
    };
  }
  return {
    key: `row:${input.sheetName}#${input.rowNumber}`,
    signal: "ROW_FALLBACK",
    normalizedName: "",
    domain: null,
  };
}

// ---------------------------------------------------------------------------
// Ambiguity review
// ---------------------------------------------------------------------------

export const AMBIGUITY_REASONS = [
  /** Same normalized name, different domains — could be one group or two firms. */
  "SAME_NAME_DIFFERENT_DOMAIN",
  /** Same domain, very different names — could be a group or a mis-typed row. */
  "SAME_DOMAIN_DIFFERENT_NAME",
  /** Free-provider e-mail and no company name: identity is unknowable. */
  "NO_IDENTITY_SIGNAL",
] as const;

export type AmbiguityReason = (typeof AMBIGUITY_REASONS)[number];

export interface DedupeReviewItem {
  readonly reason: AmbiguityReason;
  readonly signal: IdentitySignal;
  readonly left: { readonly sheetName: string; readonly rowNumber: number; readonly label: string };
  readonly right: { readonly sheetName: string; readonly rowNumber: number; readonly label: string } | null;
  readonly detail: string;
}

export interface IdentityRegistryEntry {
  readonly key: string;
  readonly signal: IdentitySignal;
  readonly normalizedName: string;
  readonly domain: string | null;
  readonly firstSeen: { readonly sheetName: string; readonly rowNumber: number; readonly label: string };
}

/**
 * Accumulates identities across all sheets, detecting ambiguous cases as it
 * goes. Nothing is merged destructively: ambiguities are recorded for a human.
 */
export class IdentityRegistry {
  private readonly byKey = new Map<string, IdentityRegistryEntry>();
  private readonly nameToKeys = new Map<string, Set<string>>();
  private readonly domainToNames = new Map<string, Set<string>>();
  private readonly reviews: DedupeReviewItem[] = [];

  /**
   * Register a row's identity.
   * @returns whether this key was already known (i.e. the row joins an
   *          existing company rather than creating a new one).
   */
  register(
    identity: CompanyIdentity,
    location: { sheetName: string; rowNumber: number; label: string },
  ): { readonly isNewCompany: boolean; readonly entry: IdentityRegistryEntry } {
    const existing = this.byKey.get(identity.key);

    if (identity.signal === "ROW_FALLBACK" && !identity.normalizedName) {
      this.reviews.push({
        reason: "NO_IDENTITY_SIGNAL",
        signal: identity.signal,
        left: location,
        right: null,
        detail:
          "row has no website, no corporate e-mail domain and no company name; " +
          "company identity cannot be determined automatically",
      });
    }

    // Same normalized name reached through different keys ⇒ possibly one firm.
    if (identity.normalizedName) {
      const keys = this.nameToKeys.get(identity.normalizedName) ?? new Set<string>();
      if (keys.size > 0 && !keys.has(identity.key)) {
        const otherKey = [...keys][0]!;
        const other = this.byKey.get(otherKey);
        this.reviews.push({
          reason: "SAME_NAME_DIFFERENT_DOMAIN",
          signal: identity.signal,
          left: location,
          right: other?.firstSeen ?? null,
          detail:
            `company name "${identity.normalizedName}" appears under two different ` +
            `identity keys (${identity.key} and ${otherKey}); NOT merged automatically`,
        });
      }
      keys.add(identity.key);
      this.nameToKeys.set(identity.normalizedName, keys);
    }

    // Same domain with a clearly different name ⇒ group company or typo.
    if (identity.domain && identity.normalizedName) {
      const names = this.domainToNames.get(identity.domain) ?? new Set<string>();
      if (names.size > 0 && !names.has(identity.normalizedName)) {
        this.reviews.push({
          reason: "SAME_DOMAIN_DIFFERENT_NAME",
          signal: identity.signal,
          left: location,
          right: this.byKey.get(identity.key)?.firstSeen ?? null,
          detail:
            `domain ${identity.domain} is shared by differently-named rows ` +
            `("${identity.normalizedName}" vs "${[...names].join('", "')}"); ` +
            `treated as ONE company because the domain match is deterministic`,
        });
      }
      names.add(identity.normalizedName);
      this.domainToNames.set(identity.domain, names);
    }

    if (existing) return { isNewCompany: false, entry: existing };

    const entry: IdentityRegistryEntry = {
      key: identity.key,
      signal: identity.signal,
      normalizedName: identity.normalizedName,
      domain: identity.domain,
      firstSeen: location,
    };
    this.byKey.set(identity.key, entry);
    return { isNewCompany: true, entry };
  }

  get companyCount(): number {
    return this.byKey.size;
  }

  get reviewItems(): readonly DedupeReviewItem[] {
    return [...this.reviews];
  }

  entries(): readonly IdentityRegistryEntry[] {
    return [...this.byKey.values()];
  }
}
