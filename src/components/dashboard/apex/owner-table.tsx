"use client";

import * as React from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { OwnerPerformance } from "@/server/dashboard/contract";
import { num, pct, rateExplanation } from "./format";

const helper = createColumnHelper<OwnerPerformance>();

/**
 * Owner performance, on the project's existing TanStack Table.
 *
 * Sorting is client-side presentation only — every number was already computed
 * on the server, so no business definition lives here.
 *
 * Brands with no assigned outreach owner appear as one clearly-labelled
 * unassigned row. That keeps the owner rows summing exactly to the totals
 * instead of quietly losing those brands, and no fake owner names or mailbox
 * addresses are invented.
 */
export function OwnerTable({ owners }: { owners: readonly OwnerPerformance[] }) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "contacted", desc: true },
  ]);

  const data = React.useMemo(() => [...owners], [owners]);

  const columns = React.useMemo(
    () => [
      helper.accessor("displayName", {
        id: "owner",
        header: "Owner",
        cell: (ctx) => (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-medium">{ctx.getValue()}</span>
            {ctx.row.original.ownerId === null ? (
              <Badge variant="outline">bez mailboxu</Badge>
            ) : null}
          </span>
        ),
      }),
      helper.accessor("brandDisplayName", { id: "brand", header: "Brand" }),
      // Every numeric column formats explicitly, so no cell can fall through to
      // an unformatted raw number.
      /*
        "Přiřazené účty", not "Účty": this counts account–owner assignments, so a
        shared account appears in more than one row and the column sums to MORE
        than the global unique-account figure. Labelling it "Účty" would present
        two different metrics under one name.
      */
      helper.accessor((row) => row.stock.accounts.assignedAccounts, {
        id: "accounts",
        header: "Přiřazené účty",
        cell: (ctx) => (
          <span
            title={
              `Účty přiřazené tomuto ownerovi. Sdílené účty se objeví u více ownerů, ` +
              `takže součet sloupce může být vyšší než počet unikátních účtů.`
            }
          >
            {num(ctx.getValue())}
          </span>
        ),
      }),
      helper.accessor((row) => row.sharedAccounts, {
        id: "shared",
        header: "Z toho sdílené",
        cell: (ctx) => (
          <span
            className={ctx.getValue() > 0 ? undefined : "text-muted-foreground"}
            title="Účty, které pod stejným brandem vede i jiný owner."
          >
            {num(ctx.getValue())}
          </span>
        ),
      }),
      helper.accessor((row) => row.stock.availableBrandLeads, {
        id: "available",
        header: "Dostupné",
        cell: (ctx) => num(ctx.getValue()),
      }),
      helper.accessor((row) => row.flow.contacted, {
        id: "contacted",
        header: "Osloveno",
        cell: (ctx) => num(ctx.getValue()),
      }),
      helper.accessor((row) => row.flow.replies, {
        id: "replies",
        header: "Odpovědi",
        cell: (ctx) => num(ctx.getValue()),
      }),
      helper.accessor((row) => row.flow.interested, {
        id: "interested",
        header: "Zájem",
        cell: (ctx) => num(ctx.getValue()),
      }),
      helper.accessor((row) => row.flow.meetingsBooked, {
        id: "meetings",
        header: "Schůzky",
        cell: (ctx) => num(ctx.getValue()),
      }),
      helper.accessor((row) => row.flow.clientsWon, {
        id: "clients",
        header: "Klienti",
        cell: (ctx) => <span className="font-medium">{num(ctx.getValue())}</span>,
      }),
      helper.accessor((row) => row.rates.replyRate.value ?? -1, {
        id: "replyRate",
        header: "Reply rate",
        cell: (ctx) => (
          <span title={rateExplanation(ctx.row.original.rates.replyRate)}>
            {pct(ctx.row.original.rates.replyRate.value)}
          </span>
        ),
      }),
      helper.accessor((row) => row.rates.winRate.value ?? -1, {
        id: "winRate",
        header: "Win rate",
        cell: (ctx) => (
          <span title={rateExplanation(ctx.row.original.rates.winRate)}>
            {pct(ctx.row.original.rates.winRate.value)}
          </span>
        ),
      }),
    ],
    [],
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const isNumeric = (id: string) => !["owner", "brand"].includes(id);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Výkon podle ownerů</CardTitle>
        <CardDescription>
          Přiřazené účty a dostupné leady jsou stav k dnešnímu dni, ostatní
          hodnoty za zvolené období. Jeden účet může vést více ownerů, takže
          součet sloupce Přiřazené účty může být vyšší než počet unikátních
          obchodních účtů v KPI. Klikem na hlavičku lze řadit.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-sm">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b border-border">
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className={cn(
                          "whitespace-nowrap px-3 py-2.5 text-xs font-medium uppercase tracking-wide text-muted-foreground first:pl-5 last:pr-5",
                          isNumeric(header.column.id) ? "text-right" : "text-left",
                        )}
                      >
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex items-center gap-1 rounded transition-colors hover:text-foreground",
                            isNumeric(header.column.id) ? "flex-row-reverse" : "",
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === "asc" ? (
                            <ArrowUp className="h-3 w-3" aria-hidden />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="h-3 w-3" aria-hidden />
                          ) : (
                            <ChevronsUpDown className="h-3 w-3 opacity-40" aria-hidden />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        "px-3 py-2.5 first:pl-5 last:pr-5",
                        isNumeric(cell.column.id) ? "text-right tabular" : "text-left",
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
