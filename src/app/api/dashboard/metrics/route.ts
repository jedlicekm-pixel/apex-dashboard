/**
 * GET /api/dashboard/metrics — read-only dashboard figures.
 *
 * This route is a thin serialiser. All business logic lives in
 * `@/server/metrics/service`, so the frontend cannot re-define what
 * "contacted", "replied" or "available" means.
 *
 * Access control: the app-wide middleware (`src/middleware.ts`) already gates
 * every path except `/login` and `/api/login`, so an unauthenticated request
 * never reaches this handler.
 *
 * Secrets: the response deliberately contains only env variable NAMES and the
 * non-secret service-account identity. No key, token or password is ever
 * serialised.
 */

import { buildDashboardMetricsReport } from "@/server/metrics/service";

/** google-auth-library needs Node APIs; it cannot run on the edge runtime. */
export const runtime = "nodejs";
/** Never cache: these figures are read live from the external source. */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const report = await buildDashboardMetricsReport();
    return Response.json(report, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    // Message only — a serialised error object could echo configuration detail.
    const message = error instanceof Error ? error.message : "Unknown server error";
    return Response.json(
      { error: "Failed to build the dashboard metrics report", detail: message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
