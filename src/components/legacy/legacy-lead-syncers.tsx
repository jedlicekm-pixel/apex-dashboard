"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AutoImporter } from "@/components/auto-importer";
import { ColorSyncer } from "@/components/color-syncer";
import { NoteSyncer } from "@/components/note-syncer";
import { NoteSyncerV2 } from "@/components/note-syncer-v2";
import { isLegacySyncRoute } from "@/components/legacy/legacy-sync-routes";

/**
 * Route-scoped mounting for the legacy lead-data syncers.
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * `AutoImporter`, `NoteSyncer`, `NoteSyncerV2` and `ColorSyncer` all seed and
 * patch the same thing: the `leads` collection behind the cold-calling
 * spreadsheet. They used to be mounted globally in `AppShell`, and each one
 * gated its toast on `pathname === "/"` — which made sense when `/` was the old
 * personal overview, and became actively wrong once `/` turned into the company
 * dashboard.
 *
 * The visible symptom was a pair of sync toasts parked over the funnel card.
 * The cause was not styling: importing ~35 000 leads and then re-matching notes
 * and pipeline colours against them is heavy work that kept the syncers in their
 * `loading` state, and that state had no dismissal path. Hiding the toast with
 * CSS would have left the pointless work running on every dashboard load.
 *
 * So the syncers now mount only on the route whose entire purpose is that lead
 * data. The company dashboard neither reads nor needs it.
 *
 * ===========================================================================
 * IMPACT, DELIBERATELY ACCEPTED
 * ===========================================================================
 * `leads` is also read by the global header notifications and the command
 * palette, plus `/outreach` and `/assistant`. Because the import is one-shot and
 * its completion flags are persisted, the only behavioural change is WHEN the
 * seed runs: on the first visit to `/cold-calling` instead of on the first visit
 * to any page. Afterwards the data is in IndexedDB and every consumer sees it.
 * Importing 35 000 rows because somebody opened a KPI page was never correct.
 *
 * Duplicate mounting across client navigations is not a concern: each syncer
 * holds a `triggered` ref for the current mount and a persisted `synced*` flag
 * across mounts, so re-entering the route cannot repeat the work.
 */

export function LegacyLeadSyncers() {
  const pathname = usePathname();
  if (!isLegacySyncRoute(pathname)) return null;

  return (
    <>
      <AutoImporter />
      <NoteSyncer />
      <NoteSyncerV2 />
      <ColorSyncer />
    </>
  );
}
