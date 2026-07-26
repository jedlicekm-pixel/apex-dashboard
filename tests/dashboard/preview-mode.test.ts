/**
 * The preview-mode gate.
 *
 * These tests pin the one property that keeps invented numbers off a production
 * dashboard: ONLY the exact string `true` may turn preview on.
 */

import { describe, expect, it } from "vitest";

import {
  evaluatePreviewMode,
  isPreviewModeEnabled,
  PREVIEW_MODE_ENABLED_VALUE,
  PREVIEW_MODE_ENV,
} from "@/server/dashboard/preview-mode";

describe("preview mode gate", () => {
  it("is ON for exactly the string true", () => {
    expect(isPreviewModeEnabled({ [PREVIEW_MODE_ENV]: "true" })).toBe(true);
    expect(PREVIEW_MODE_ENABLED_VALUE).toBe("true");
  });

  it("tolerates surrounding whitespace only", () => {
    expect(isPreviewModeEnabled({ [PREVIEW_MODE_ENV]: "  true  " })).toBe(true);
  });

  it("is OFF when the variable is absent", () => {
    const decision = evaluatePreviewMode({});
    expect(decision.enabled).toBe(false);
    expect(decision.rawValuePresent).toBe(false);
    expect(decision.warning).toBeNull();
  });

  it("is OFF for false", () => {
    const decision = evaluatePreviewMode({ [PREVIEW_MODE_ENV]: "false" });
    expect(decision.enabled).toBe(false);
    expect(decision.warning).toBeNull();
  });

  it("is OFF for an empty value", () => {
    expect(isPreviewModeEnabled({ [PREVIEW_MODE_ENV]: "" })).toBe(false);
    expect(isPreviewModeEnabled({ [PREVIEW_MODE_ENV]: "   " })).toBe(false);
  });

  it.each(["TRUE", "True", "1", "yes", "on", "enabled", "0", "no"])(
    "is safely OFF for the invalid value %s",
    (value) => {
      const decision = evaluatePreviewMode({ [PREVIEW_MODE_ENV]: value });
      expect(decision.enabled).toBe(false);
    },
  );

  it("warns about an unrecognised value instead of silently ignoring it", () => {
    const decision = evaluatePreviewMode({ [PREVIEW_MODE_ENV]: "TRUE" });
    expect(decision.enabled).toBe(false);
    expect(decision.rawValuePresent).toBe(true);
    expect(decision.warning).toContain(`${PREVIEW_MODE_ENV}=true`);
  });

  it("never leaks the variable value into the decision object", () => {
    const decision = evaluatePreviewMode({ [PREVIEW_MODE_ENV]: "some-unexpected-value" });
    expect(JSON.stringify(decision)).not.toContain("some-unexpected-value");
  });
});
