/**
 * Brand and people catalog — the authoritative list of brands the system
 * reports on, plus the people who work under them.
 *
 * DESIGN DECISION (why a code catalog and not a DB seed):
 * Brands are a closed, slowly-changing set that the whole domain layer keys
 * off (`brandId` is a literal union, so the type system catches typos at
 * compile time). Seeding them from a database would push brand validation to
 * runtime and give up that guarantee. The DDL in `src/server/db/schema.sql`
 * still stores brands as rows so they carry timestamps and can be
 * deactivated — this file is the source of truth used to seed it.
 *
 * The person↔brand relation is deliberately many-to-many (`BRAND_MEMBERSHIPS`)
 * because one person may work for several brands in the future. Nothing in the
 * domain may assume "one person = exactly one brand".
 */

import type { Brand, BrandId, BrandMembership, Person, PersonId } from "@/server/domain";

export const BRAND_IDS = ["effitex", "replion", "eniq", "speekly"] as const;

export const BRANDS: readonly Brand[] = [
  {
    id: "effitex",
    slug: "effitex",
    displayName: "Effitex",
    isActive: true,
    outreachStartedOn: null,
  },
  {
    id: "replion",
    slug: "replion",
    displayName: "Replion",
    isActive: true,
    outreachStartedOn: null,
  },
  {
    id: "eniq",
    slug: "eniq",
    displayName: "Eniq",
    isActive: true,
    outreachStartedOn: null,
  },
  {
    id: "speekly",
    slug: "speekly",
    displayName: "Speekly",
    isActive: true,
    outreachStartedOn: null,
  },
];

const BRANDS_BY_ID = new Map<BrandId, Brand>(BRANDS.map((b) => [b.id, b]));

export function getBrand(id: BrandId): Brand {
  const brand = BRANDS_BY_ID.get(id);
  // Unreachable for a valid BrandId; guards against an unsynced catalog.
  if (!brand) throw new Error(`Unknown brandId: ${id}`);
  return brand;
}

export function isBrandId(value: string): value is BrandId {
  return (BRAND_IDS as readonly string[]).includes(value);
}

/**
 * People currently working in outreach.
 *
 * `id` is a stable internal slug. It intentionally does NOT encode the brand —
 * brand attribution lives in BRAND_MEMBERSHIPS and, for legacy Sheets rows, in
 * the explicit sheet map (`legacy-sheets.ts`).
 */
export const PEOPLE: readonly Person[] = [
  { id: "mikeska", firstName: "Petr", lastName: "Mikeška", isActive: true },
  { id: "verner", firstName: "Jakub", lastName: "Verner", isActive: true },
  { id: "tomasek", firstName: "Michal", lastName: "Tomášek", isActive: true },
  { id: "vondracek", firstName: "Jakub", lastName: "Vondráček", isActive: true },
  { id: "prochazka", firstName: "Milan", lastName: "Procházka", isActive: true },
  { id: "bartak", firstName: "Filip", lastName: "Barták", isActive: true },
  { id: "richtr", firstName: "Tomáš", lastName: "Richtr", isActive: true },
];

const PEOPLE_BY_ID = new Map<PersonId, Person>(PEOPLE.map((p) => [p.id, p]));

export function getPerson(id: PersonId): Person | null {
  return PEOPLE_BY_ID.get(id) ?? null;
}

export function personDisplayName(person: Person): string {
  return [person.firstName, person.lastName].filter(Boolean).join(" ");
}

export function isPersonId(value: string): value is PersonId {
  return PEOPLE_BY_ID.has(value);
}

/**
 * Many-to-many person↔brand assignment.
 *
 * Current state: six people on Effitex, one on Replion. Eniq and Speekly have
 * no outreach people yet — that is a real fact about the business, not missing
 * data, so they simply have no memberships.
 */
export const BRAND_MEMBERSHIPS: readonly BrandMembership[] = [
  { personId: "mikeska", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "verner", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "tomasek", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "vondracek", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "prochazka", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "bartak", brandId: "effitex", role: "outreach", isActive: true },
  { personId: "richtr", brandId: "replion", role: "outreach", isActive: true },
];

export function brandIdsForPerson(personId: PersonId): BrandId[] {
  return BRAND_MEMBERSHIPS.filter((m) => m.personId === personId && m.isActive).map(
    (m) => m.brandId,
  );
}

export function peopleForBrand(brandId: BrandId): Person[] {
  const ids = new Set(
    BRAND_MEMBERSHIPS.filter((m) => m.brandId === brandId && m.isActive).map(
      (m) => m.personId,
    ),
  );
  return PEOPLE.filter((p) => ids.has(p.id));
}
