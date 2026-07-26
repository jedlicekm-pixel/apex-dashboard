/**
 * The preview-mode gate.
 *
 * Preview data is a development convenience, so the switch is deliberately
 * unforgiving: ONLY the exact string `true` enables it.
 *
 *   DASHBOARD_PREVIEW_MODE=true    → ON
 *   DASHBOARD_PREVIEW_MODE=false   → off
 *   DASHBOARD_PREVIEW_MODE=1       → off  (not the documented value)
 *   DASHBOARD_PREVIEW_MODE=TRUE    → off  (not the documented value)
 *   variable absent                → off
 *
 * Anything ambiguous resolves to OFF. The failure mode of a loose parser here
 * would be invented numbers appearing on a production dashboard, which is far
 * worse than a developer having to fix a typo.
 *
 * This gate is the ONLY thing that turns preview on. A Sheets error, a database
 * error or any other failure must never reach for it — see snapshot-service.ts.
 */

export const PREVIEW_MODE_ENV = "DASHBOARD_PREVIEW_MODE" as const;

/** The one value that enables preview. */
export const PREVIEW_MODE_ENABLED_VALUE = "true" as const;

export interface PreviewModeDecision {
  readonly enabled: boolean;
  /** The raw value's presence, never the value of any secret. */
  readonly rawValuePresent: boolean;
  /**
   * Set when the variable was present but not exactly `true`, so a typo is
   * visible instead of silently behaving like "off".
   */
  readonly warning: string | null;
}

export function evaluatePreviewMode(
  env: Record<string, string | undefined> = process.env,
): PreviewModeDecision {
  const raw = env[PREVIEW_MODE_ENV];

  if (raw === undefined) {
    return { enabled: false, rawValuePresent: false, warning: null };
  }

  const trimmed = raw.trim();
  if (trimmed === PREVIEW_MODE_ENABLED_VALUE) {
    return { enabled: true, rawValuePresent: true, warning: null };
  }

  if (trimmed === "" || trimmed === "false") {
    return { enabled: false, rawValuePresent: true, warning: null };
  }

  return {
    enabled: false,
    rawValuePresent: true,
    warning:
      `${PREVIEW_MODE_ENV} is set to an unrecognised value and preview mode is ` +
      `therefore OFF. Use exactly ${PREVIEW_MODE_ENV}=${PREVIEW_MODE_ENABLED_VALUE}.`,
  };
}

export function isPreviewModeEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return evaluatePreviewMode(env).enabled;
}
