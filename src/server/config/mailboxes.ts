/**
 * Mailbox configuration, loaded from this project's environment only.
 *
 * HARD RULE: a mailbox address is NEVER derived from a person's name, a brand
 * name, a sheet title or a guessed address format. If the address is not in the
 * active project's configuration, it is reported as MISSING. An invented address
 * would eventually be used to send real mail to real companies, so guessing is
 * not an acceptable convenience here.
 *
 * Expected env variables, one pair per owner slug:
 *   MAILBOX_<OWNER>_ADDRESS    the address outreach is sent from
 *   MAILBOX_<OWNER>_PASSWORD   credentials — only the NAME is ever exposed
 *
 * Example: MAILBOX_MIKESKA_ADDRESS, MAILBOX_MIKESKA_PASSWORD
 *
 * Phase 1 reads no mailbox and sends nothing. This module exists so the
 * dashboard can state precisely which mailboxes are configured and which are
 * not, instead of silently reporting zeros.
 */

import { BRAND_MEMBERSHIPS, getPerson, personDisplayName } from "@/server/config/brands";
import { hasEnv, readSecret } from "@/server/config/env";
import type { BrandId, Mailbox, MailboxProvider, PersonId } from "@/server/domain";

export function mailboxAddressEnvName(ownerId: PersonId): string {
  return `MAILBOX_${ownerId.toUpperCase()}_ADDRESS`;
}

export function mailboxPasswordEnvName(ownerId: PersonId): string {
  return `MAILBOX_${ownerId.toUpperCase()}_PASSWORD`;
}

export interface MailboxConfigEntry {
  readonly brandId: BrandId;
  readonly ownerId: PersonId;
  readonly ownerDisplayName: string;
  /** Resolved mailbox, or `null` when the address is not configured. */
  readonly mailbox: Mailbox | null;
  readonly status: "CONFIGURED" | "MISSING_ADDRESS" | "MISSING_CREDENTIALS";
  /** Env var names that need to be set. Names only — never values. */
  readonly missingEnv: readonly string[];
}

export interface MailboxConfigReport {
  readonly entries: readonly MailboxConfigEntry[];
  readonly configuredCount: number;
  readonly missingCount: number;
  /** Brands that have no outreach mailbox at all — a real business fact. */
  readonly brandsWithoutMailbox: readonly BrandId[];
}

function detectProvider(address: string | null): MailboxProvider {
  if (!address) return "UNKNOWN";
  const domain = address.split("@")[1]?.toLowerCase() ?? "";
  if (domain.endsWith("gmail.com") || domain.endsWith("googlemail.com")) return "GMAIL";
  if (
    domain.endsWith("outlook.com") ||
    domain.endsWith("hotmail.com") ||
    domain.endsWith("office365.com")
  ) {
    return "OUTLOOK";
  }
  // A custom domain says nothing about the transport, so stay honest.
  return "UNKNOWN";
}

/**
 * Build the mailbox report from `BRAND_MEMBERSHIPS` (who works for which brand)
 * crossed with the environment (which addresses are actually configured).
 */
export function getMailboxConfigReport(): MailboxConfigReport {
  const entries: MailboxConfigEntry[] = [];

  for (const membership of BRAND_MEMBERSHIPS) {
    if (!membership.isActive) continue;
    const person = getPerson(membership.personId);
    if (!person) continue;

    const addressEnv = mailboxAddressEnvName(membership.personId);
    const passwordEnv = mailboxPasswordEnvName(membership.personId);
    const address = readSecret(addressEnv) ?? null;
    const hasPassword = hasEnv(passwordEnv);

    const missingEnv: string[] = [];
    if (!address) missingEnv.push(addressEnv);
    if (!hasPassword) missingEnv.push(passwordEnv);

    const status: MailboxConfigEntry["status"] = !address
      ? "MISSING_ADDRESS"
      : hasPassword
        ? "CONFIGURED"
        : "MISSING_CREDENTIALS";

    entries.push({
      brandId: membership.brandId,
      ownerId: membership.personId,
      ownerDisplayName: personDisplayName(person),
      status,
      missingEnv,
      mailbox: address
        ? {
            id: `mailbox-${membership.brandId}-${membership.personId}`,
            brandId: membership.brandId,
            ownerId: membership.personId,
            emailAddress: address,
            provider: detectProvider(address),
            isActive: true,
            // Reference only. The password value never enters the domain model.
            credentialsRef: hasPassword ? passwordEnv : null,
          }
        : null,
    });
  }

  const brandsWithMailbox = new Set(
    entries.filter((e) => e.mailbox !== null).map((e) => e.brandId),
  );
  const allBrands: BrandId[] = ["effitex", "replion", "eniq", "speekly"];

  return {
    entries,
    configuredCount: entries.filter((e) => e.status === "CONFIGURED").length,
    missingCount: entries.filter((e) => e.status !== "CONFIGURED").length,
    brandsWithoutMailbox: allBrands.filter((b) => !brandsWithMailbox.has(b)),
  };
}
