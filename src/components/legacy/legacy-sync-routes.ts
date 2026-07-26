/**
 * Which routes the legacy lead-data syncers belong to.
 *
 * Kept in its own module with no component imports: both the mounting wrapper
 * (`legacy-lead-syncers.tsx`) and the individual syncers import this predicate,
 * and putting it next to the wrapper would create an import cycle.
 *
 * One source of truth for the rule, so the mounting condition and the toast
 * condition can never drift apart.
 */

/** Route prefixes whose data the legacy syncers actually maintain. */
export const LEGACY_SYNC_ROUTE_PREFIXES = ["/cold-calling"] as const;

/**
 * Pure predicate — exported so the routing rule is unit-testable without a DOM.
 * Matches the prefix itself and any nested path below it.
 */
export function isLegacySyncRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return LEGACY_SYNC_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
