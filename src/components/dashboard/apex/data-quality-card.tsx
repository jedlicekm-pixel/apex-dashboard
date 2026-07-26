import * as React from "react";
import { Ban, Copy, FileWarning, ScanSearch } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardDataQuality } from "@/server/dashboard/contract";
import { num, pct } from "./format";

/**
 * Data quality.
 *
 * The four problem types are shown separately on purpose. An invalid row, a
 * deliberately blocked row, a duplicate and an ambiguous row needing human
 * review are different situations with different fixes — lumping them into one
 * "errors" number hides what to do next.
 */
export function DataQualityCard({ quality }: { quality: DashboardDataQuality }) {
  const rows = [
    {
      key: "invalid",
      icon: FileWarning,
      label: "Neplatné řádky",
      value: quality.invalidRows,
      hint: "Nepoužitelný nebo chybný záznam, například neplatná e-mailová adresa.",
      accent: "0 72% 58%",
    },
    {
      key: "blocked",
      icon: Ban,
      label: "Blokované řádky",
      value: quality.blockedRows,
      hint: "Záměrně vyřazené z oslovování (do not send / do not contact).",
      accent: "38 95% 58%",
    },
    {
      key: "duplicate",
      icon: Copy,
      label: "Duplicity",
      value: quality.duplicateRows,
      hint: "Opakovaná kombinace firma × brand. Ponechány, ne smazány.",
      accent: "280 70% 68%",
    },
    {
      key: "review",
      icon: ScanSearch,
      label: "K ruční kontrole",
      value: quality.reviewItems,
      hint: "Nejednoznačná identita účtu. Nikdy se neslučuje automaticky.",
      accent: "190 80% 55%",
    },
  ] as const;

  const share = quality.rawLeadRows > 0 ? quality.uniqueEmails / quality.rawLeadRows : null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Datová kvalita</CardTitle>
        <CardDescription>
          Stav k dnešnímu dni. Každý typ problému je vedený zvlášť, protože každý
          se řeší jinak.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.key}
                className="rounded-lg border border-border bg-surface-muted/40 p-3"
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: `hsl(${row.accent})` }}
                    aria-hidden
                  />
                  <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {row.label}
                  </span>
                </div>
                <p className="mt-1 text-xl font-semibold tabular">{num(row.value)}</p>
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{row.hint}</p>
              </div>
            );
          })}
        </div>

        <div className="space-y-1.5 border-t border-border pt-3 text-xs lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Zdrojové řádky</span>
            <span className="tabular font-medium">{num(quality.rawLeadRows)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Unikátní e-maily</span>
            <span className="tabular font-medium">
              {num(quality.uniqueEmails)}
              <span className="ml-1.5 font-normal text-muted-foreground">
                ({pct(share)})
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Řádky bez unikátního e-mailu</span>
            <span className="tabular font-medium">{num(quality.rowsWithoutUniqueEmail)}</span>
          </div>
          <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
            Počet zdrojových řádků není počet firem. Účty se počítají zvlášť,
            protože pobočky a hotely jedné skupiny sdílejí domény.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
