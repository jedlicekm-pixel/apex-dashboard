/**
 * Account identity and deduplication.
 *
 * ===========================================================================
 * PHASE 1.1 CORRECTION — why the previous rule was wrong
 * ===========================================================================
 * Phase 1 used the registrable domain alone as a company identity, so every row
 * sharing a domain collapsed into ONE record. That destroys real outreach
 * targets:
 *
 *   Clarion Congress Hotel Prague          ┐
 *   Clarion Hotel Prague Old Town          │ same domain,
 *   Clarion Hotel Prague City              │ four separate businesses
 *   Clarion Congress Hotel České Budějovice┘
 *
 * Hotels, branches, franchises, brands and business units legitimately share a
 * domain while remaining separate opportunities. A domain is therefore evidence
 * of a shared ORGANISATION, never proof of the same ACCOUNT.
 *
 * ===========================================================================
 * MODEL DECISION (deliberately the smallest safe change)
 * ===========================================================================
 * `Company` keeps its name but now means **an outreach target / business
 * account**, not necessarily a legal entity. Rather than introducing a full
 * Organization/Account split — which would touch entities, repositories, the
 * DDL, the pipeline, every metric and every test — accounts carry an optional
 * `organizationDomain`. That groups them for reporting WITHOUT merging them,
 * removes the destructive behaviour immediately, and leaves a clean path to a
 * real `Organization` entity later: the grouping key already exists.
 *
 * ===========================================================================
 * THE RULES
 * ===========================================================================
 *   same normalized name + same domain   → automatic match (only auto-merge)
 *   same domain + different name         → NOT merged, review item
 *   same name  + different domain        → NOT merged, review item
 *   normalized name with no domain       → NOT merged, review item
 *   domain with no usable name           → NOT merged, review item
 *   free-provider e-mail                 → never a company identifier
 *
 * Anything ambiguous stays a SEPARATE outreach target until a human merges it.
 * Rationale is unchanged and now applied consistently: an incorrect merge
 * silently destroys two opportunities and is very hard to detect afterwards; a
 * duplicate is visible and cheap to fix.
 */

import {
  emailDomain,
  isFreeEmailDomain,
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from "@/server/lib/text";

export const IDENTITY_SIGNALS = [
  /** Domain AND a usable name. The only combination that may auto-merge. */
  "DOMAIN_AND_NAME",
  /** A domain, but no usable company name. */
  "DOMAIN_ONLY",
  /** A company name, but no domain to confirm it. */
  "NAME_ONLY",
  /** Only a free-provider e-mail address. */
  "EMAIL_ONLY",
  /** Nothing usable at all. */
  "NONE",
] as const;

export type IdentitySignal = (typeof IDENTITY_SIGNALS)[number];

export const AMBIGUITY_REASONS = [
  /** Two different names under one domain — a group, branches or franchises. */
  "SAME_DOMAIN_DIFFERENT_NAME",
  /** One name under two domains — could be one firm or two. */
  "SAME_NAME_DIFFERENT_DOMAIN",
  /** A domain with no name to confirm which unit of it this row is. */
  "DOMAIN_WITHOUT_NAME",
  /** A name with no domain to confirm it. */
  "NAME_WITHOUT_DOMAIN",
  /** Free-provider e-mail and no company name: identity is unknowable. */
  "NO_IDENTITY_SIGNAL",
] as const;

export type AmbiguityReason = (typeof AMBIGUITY_REASONS)[number];

export interface AccountIdentity {
  /** Deterministic key rows are grouped on. */
  readonly key: string;
  readonly signal: IdentitySignal;
  readonly normalizedName: string;
  readonly domain: string | null;
  /**
   * Grouping key for reporting — accounts sharing it belong to the same
   * organisation. It NEVER merges accounts.
   */
  readonly organizationDomain: string | null;
  /** True only for DOMAIN_AND_NAME. Everything else stays row-unique. */
  readonly canAutoMerge: boolean;
  /** Why this row cannot auto-merge, when it cannot. */
  readonly ambiguity: AmbiguityReason | null;
}

export interface IdentityInput {
  readonly companyName: string;
  readonly email: string;
  readonly website: string;
  /** Used for the row-unique fallback key. */
  readonly sheetName: string;
  readonly rowNumber: number;
}

/**
 * Derive the outreach-target identity for a parsed row.
 *
 * Only a domain **plus** a name produces a mergeable key. Every weaker signal
 * produces a row-unique key, so two ambiguous rows can never silently collapse.
 */
export function deriveAccountIdentity(input: IdentityInput): AccountIdentity {
  const normalizedName = normalizeCompanyName(input.companyName);

  // A corporate e-mail domain is accepted; a free provider identifies nobody.
  const websiteDomain = normalizeDomain(input.website);
  const mailDomain = emailDomain(input.email);
  const domain =
    websiteDomain ?? (mailDomain && !isFreeEmailDomain(mailDomain) ? mailDomain : null);

  const rowKey = `row:${input.sheetName}#${input.rowNumber}`;

  if (domain && normalizedName) {
    return {
      // Both signals in the key: same name + same domain is the same account,
      // a different name under the same domain is a different account.
      key: `acct:${domain}|${normalizedName}`,
      signal: "DOMAIN_AND_NAME",
      normalizedName,
      domain,
      organizationDomain: domain,
      canAutoMerge: true,
      ambiguity: null,
    };
  }

  if (domain && !normalizedName) {
    // Which unit of this organisation is unknowable. Two nameless rows on one
    // domain may be two different hotels, so they stay apart.
    return {
      key: rowKey,
      signal: "DOMAIN_ONLY",
      normalizedName: "",
      domain,
      organizationDomain: domain,
      canAutoMerge: false,
      ambiguity: "DOMAIN_WITHOUT_NAME",
    };
  }

  if (!domain && normalizedName) {
    // A name on its own is not a confirming signal — two "Bistro" rows are not
    // evidence of one business.
    return {
      key: rowKey,
      signal: "NAME_ONLY",
      normalizedName,
      domain: null,
      organizationDomain: null,
      canAutoMerge: false,
      ambiguity: "NAME_WITHOUT_DOMAIN",
    };
  }

  const email = normalizeEmail(input.email);
  return {
    key: rowKey,
    signal: email ? "EMAIL_ONLY" : "NONE",
    normalizedName: "",
    domain: null,
    organizationDomain: null,
    canAutoMerge: false,
    ambiguity: "NO_IDENTITY_SIGNAL",
  };
}

// ---------------------------------------------------------------------------
// Review queue
// ---------------------------------------------------------------------------

export interface ReviewLocation {
  readonly sheetName: string;
  readonly rowNumber: number;
  readonly label: string;
}

export interface DedupeReviewItem {
  readonly reason: AmbiguityReason;
  readonly signal: IdentitySignal;
  readonly left: ReviewLocation;
  readonly right: ReviewLocation | null;
  readonly detail: string;
  /** What a human is being asked to decide. */
  readonly suggestedAction: string;
}

export interface IdentityRegistryEntry {
  readonly key: string;
  readonly signal: IdentitySignal;
  readonly normalizedName: string;
  readonly domain: string | null;
  readonly organizationDomain: string | null;
  readonly firstSeen: ReviewLocation;
}

/**
 * Accumulates identities across all sheets and records every ambiguity.
 *
 * Nothing is ever merged destructively: the registry only groups rows whose
 * identity keys are equal, and equal keys are only produced by the
 * DOMAIN_AND_NAME rule.
 */
export class IdentityRegistry {
  private readonly byKey = new Map<string, IdentityRegistryEntry>();
  private readonly domainToNames = new Map<string, Set<string>>();
  private readonly nameToDomains = new Map<string, Set<string>>();
  private readonly reviews: DedupeReviewItem[] = [];
  /**
   * Cross-row ambiguities are raised ONCE per affected domain (or name), not
   * once per row. A reviewer needs "decathlon.cz hosts two named accounts",
   * not the same sentence repeated for every row on that domain.
   */
  private readonly raised = new Set<string>();

  register(
    identity: AccountIdentity,
    location: ReviewLocation,
  ): { readonly isNewAccount: boolean; readonly entry: IdentityRegistryEntry } {
    const existing = this.byKey.get(identity.key);

    // --- identity-level ambiguity (this row alone cannot be confirmed) ------
    if (identity.ambiguity === "DOMAIN_WITHOUT_NAME") {
      this.reviews.push({
        reason: "DOMAIN_WITHOUT_NAME",
        signal: identity.signal,
        left: location,
        right: null,
        detail:
          `row has the domain ${identity.domain} but no company name, so which ` +
          `unit of that organisation it represents cannot be determined`,
        suggestedAction: "add a company name, or merge this row manually",
      });
    } else if (identity.ambiguity === "NAME_WITHOUT_DOMAIN") {
      this.reviews.push({
        reason: "NAME_WITHOUT_DOMAIN",
        signal: identity.signal,
        left: location,
        right: null,
        detail:
          `row has the name "${identity.normalizedName}" but no website and no ` +
          `corporate e-mail domain, so the name cannot be confirmed`,
        suggestedAction: "add a website or a corporate e-mail, or merge manually",
      });
    } else if (identity.ambiguity === "NO_IDENTITY_SIGNAL") {
      this.reviews.push({
        reason: "NO_IDENTITY_SIGNAL",
        signal: identity.signal,
        left: location,
        right: null,
        detail:
          "row has no website, no corporate e-mail domain and no company name; " +
          "account identity cannot be determined automatically",
        suggestedAction: "complete the row, or merge manually",
      });
    }

    // --- cross-row ambiguity ------------------------------------------------
    if (identity.domain && identity.normalizedName) {
      const names = this.domainToNames.get(identity.domain) ?? new Set<string>();
      const others = [...names].filter((n) => n !== identity.normalizedName);
      const domainKey = `SAME_DOMAIN_DIFFERENT_NAME:${identity.domain}`;
      if (others.length > 0 && !this.raised.has(domainKey)) {
        this.raised.add(domainKey);
        this.reviews.push({
          reason: "SAME_DOMAIN_DIFFERENT_NAME",
          signal: identity.signal,
          left: location,
          right: this.firstSeenForName(identity.domain, others[0]!),
          detail:
            `domain ${identity.domain} is used by differently-named rows ` +
            `("${identity.normalizedName}" vs "${others.join('", "')}"). Kept as ` +
            `SEPARATE outreach targets — branches, hotels and franchises share a ` +
            `domain but are distinct opportunities.`,
          suggestedAction:
            "confirm whether these are one account or several; merge only if truly identical",
        });
      }
      names.add(identity.normalizedName);
      this.domainToNames.set(identity.domain, names);

      const domains = this.nameToDomains.get(identity.normalizedName) ?? new Set<string>();
      const otherDomains = [...domains].filter((d) => d !== identity.domain);
      const nameKey = `SAME_NAME_DIFFERENT_DOMAIN:${identity.normalizedName}`;
      if (otherDomains.length > 0 && !this.raised.has(nameKey)) {
        this.raised.add(nameKey);
        this.reviews.push({
          reason: "SAME_NAME_DIFFERENT_DOMAIN",
          signal: identity.signal,
          left: location,
          right: null,
          detail:
            `name "${identity.normalizedName}" appears under different domains ` +
            `(${identity.domain} vs ${otherDomains.join(", ")}); NOT merged automatically`,
          suggestedAction: "confirm whether these are the same business",
        });
      }
      domains.add(identity.domain);
      this.nameToDomains.set(identity.normalizedName, domains);
    }

    if (existing) return { isNewAccount: false, entry: existing };

    const entry: IdentityRegistryEntry = {
      key: identity.key,
      signal: identity.signal,
      normalizedName: identity.normalizedName,
      domain: identity.domain,
      organizationDomain: identity.organizationDomain,
      firstSeen: location,
    };
    this.byKey.set(identity.key, entry);
    return { isNewAccount: true, entry };
  }

  private firstSeenForName(domain: string, name: string): ReviewLocation | null {
    for (const entry of this.byKey.values()) {
      if (entry.domain === domain && entry.normalizedName === name) return entry.firstSeen;
    }
    return null;
  }

  get accountCount(): number {
    return this.byKey.size;
  }

  /** Distinct organisations, i.e. distinct grouping domains. */
  get organizationDomainCount(): number {
    const domains = new Set<string>();
    for (const entry of this.byKey.values()) {
      if (entry.organizationDomain) domains.add(entry.organizationDomain);
    }
    return domains.size;
  }

  get reviewItems(): readonly DedupeReviewItem[] {
    return [...this.reviews];
  }

  entries(): readonly IdentityRegistryEntry[] {
    return [...this.byKey.values()];
  }
}
