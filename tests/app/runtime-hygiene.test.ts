/**
 * Guards for the runtime problems this interphase fixed.
 *
 * Three of them are structural assertions over source files rather than DOM
 * tests. That is deliberate: there is no DOM test environment installed
 * (`jsdom` / `happy-dom` are not dependencies) and adding one just to assert
 * "this component is not mounted here" would be a new dependency for a fact that
 * is statically decidable. Where behaviour IS decidable in plain Node — the route
 * predicate — it is tested as behaviour.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  LEGACY_SYNC_ROUTE_PREFIXES,
  isLegacySyncRoute,
} from "@/components/legacy/legacy-sync-routes";
import { readCode, readSource } from "../helpers/source";

const root = process.cwd();
const read = readSource;

describe("legacy sync route predicate", () => {
  it("matches the legacy lead workspace itself", () => {
    expect(isLegacySyncRoute("/cold-calling")).toBe(true);
  });

  it("matches nested legacy routes", () => {
    expect(isLegacySyncRoute("/cold-calling/lead-123")).toBe(true);
    expect(isLegacySyncRoute("/cold-calling/settings/columns")).toBe(true);
  });

  it("does NOT match the dashboard root — this is the toast regression", () => {
    expect(isLegacySyncRoute("/")).toBe(false);
  });

  it("does NOT match the performance detail route", () => {
    expect(isLegacySyncRoute("/performance")).toBe(false);
  });

  it("does NOT match other app routes", () => {
    for (const path of ["/habits", "/tasks", "/login", "/settings"]) {
      expect(isLegacySyncRoute(path)).toBe(false);
    }
  });

  it("does NOT match a route that merely starts with the same characters", () => {
    // `/cold-callingXYZ` is a different route; only a full segment counts.
    expect(isLegacySyncRoute("/cold-callingXYZ")).toBe(false);
    expect(isLegacySyncRoute("/cold-calling-archive")).toBe(false);
  });

  it("treats a missing pathname as not-legacy instead of throwing", () => {
    expect(isLegacySyncRoute(null)).toBe(false);
    expect(isLegacySyncRoute(undefined)).toBe(false);
    expect(isLegacySyncRoute("")).toBe(false);
  });

  it("declares its prefixes explicitly, so the scope is reviewable", () => {
    expect([...LEGACY_SYNC_ROUTE_PREFIXES]).toEqual(["/cold-calling"]);
  });
});

describe("legacy syncers are mounted through the route gate, not globally", () => {
  const shell = read("src/components/layout/app-shell.tsx");
  const gate = read("src/components/legacy/legacy-lead-syncers.tsx");

  it("the app shell no longer mounts the syncers directly", () => {
    for (const name of ["AutoImporter", "NoteSyncer", "NoteSyncerV2", "ColorSyncer"]) {
      expect(shell).not.toContain(name);
    }
  });

  it("the app shell mounts the gate exactly once", () => {
    const mounts = shell.match(/<LegacyLeadSyncers\b/g) ?? [];
    expect(mounts).toHaveLength(1);
  });

  it("the gate decides from the current pathname", () => {
    expect(gate).toContain("usePathname");
    expect(gate).toContain("isLegacySyncRoute");
  });

  it("the gate renders nothing off the legacy routes", () => {
    // A single early return keeps the decision in one place.
    expect(gate).toMatch(/if\s*\(!\s*isLegacySyncRoute\([\s\S]*?\)\s*\)\s*\{?\s*return null/);
  });

  it("every syncer gates its toasts on the legacy routes, not on `/`", () => {
    for (const file of [
      "src/components/auto-importer.tsx",
      "src/components/note-syncer.tsx",
      "src/components/note-syncer-v2.tsx",
      "src/components/color-syncer.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("isLegacySyncRoute(pathname)");
      // The old condition is what put toasts on the dashboard.
      expect(source, file).not.toContain('pathname === "/"');
    }
  });
});

describe("the dashboard is fixed at the runtime level, not visually", () => {
  it("no dashboard component hides toasts with CSS", () => {
    for (const file of [
      "src/components/dashboard/apex/dashboard-overview.tsx",
      "src/components/dashboard/apex/performance-view.tsx",
      "src/components/layout/app-shell.tsx",
      "src/app/globals.css",
    ]) {
      const source = read(file);
      expect(source, file).not.toMatch(/\[data-sonner|sonner[^\s]*\s*\{[^}]*display\s*:\s*none/i);
      expect(source, file).not.toMatch(/\.toast[^\s{]*\s*\{[^}]*(display\s*:\s*none|visibility\s*:\s*hidden)/i);
    }
  });
});

describe("app icon and metadata", () => {
  it("ships an icon asset, so the browser does not request a missing favicon", () => {
    expect(existsSync(resolve(root, "src/app/icon.svg"))).toBe(true);
  });

  it("the icon is a real, self-contained SVG", () => {
    const svg = read("src/app/icon.svg");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(svg).toContain("viewBox");
    // Nothing is fetched when the icon renders. `xmlns="http://www.w3.org/2000/
    // svg"` is a namespace identifier, not a request, so only real references
    // are forbidden: embedded bitmaps, external use, and remote hrefs.
    expect(svg).not.toContain("<image");
    expect(svg).not.toContain("xlink:href");
    expect(svg).not.toMatch(/href\s*=\s*"https?:/);
    expect(svg).not.toMatch(/url\(\s*['"]?https?:/);
  });

  it("the layout declares the dashboard title and the icon", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('title: "Apex Dashboard"');
    expect(layout).toContain("/icon.svg");
  });

  it("nothing points at a favicon file that does not exist", () => {
    // The 404 came from the browser probing `/favicon.ico` because no icon was
    // declared at all. The fix is to declare `/icon.svg`, not to add an .ico —
    // so no code may reference one, though a comment may explain the history.
    const layout = readCode("src/app/layout.tsx");
    expect(layout).not.toContain("favicon");
    expect(existsSync(resolve(root, "public/favicon.ico"))).toBe(false);
  });
});

describe("/performance runs on the shared dashboard contract", () => {
  const page = read("src/app/performance/page.tsx");

  it("reads its data from the same snapshot service as `/`", () => {
    expect(page).toContain("getDashboardSnapshot");
    expect(page).toContain("@/server/dashboard/snapshot-service");
  });

  it("accepts the same brand and period filters", () => {
    expect(page).toContain("params.brand");
    expect(page).toContain("params.period");
    expect(page).toContain("isDashboardPeriodId");
    expect(page).toContain("isBrandId");
  });

  it("is dynamic, so env and filters are read per request", () => {
    expect(page).toContain('export const dynamic = "force-dynamic"');
  });

  it("no longer reads the emptied personal metrics array", () => {
    expect(page).not.toContain("useAppStore");
    expect(page).not.toContain("performanceHeatmap");
  });
});

describe("the removed dashboard implementations are really gone", () => {
  const removed = [
    "src/components/dashboard/kpi-card.tsx",
    "src/components/dashboard/ai-summary.tsx",
    "src/components/dashboard/dashboard-charts.tsx",
    "src/components/performance/perf-heatmap.tsx",
  ];

  it("their files no longer exist", () => {
    for (const file of removed) {
      expect(existsSync(resolve(root, file)), file).toBe(false);
    }
  });

  it("the synthesised heatmap helper is gone from analytics", () => {
    const analytics = read("src/lib/analytics.ts");
    expect(analytics).not.toContain("export function performanceHeatmap");
    expect(analytics).not.toContain("export function statusBreakdown");
    // Helpers that `/habits` and the assistant still use must remain.
    expect(analytics).toContain("export function habitScoreForDate");
    expect(analytics).toContain("export function lastNDays");
    expect(analytics).toContain("export function computeKpis");
  });
});
