import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BrandPerformance } from "@/server/dashboard/contract";
import { num, pct, rateExplanation } from "./format";

/**
 * Brand performance. All four brands are always listed, including the two that
 * have not started outreach yet — an explicit "nezahájeno" row is information,
 * a missing row would look like an omission.
 */
export function BrandTable({
  brands,
  activeBrandId,
}: {
  brands: readonly BrandPerformance[];
  activeBrandId: string | null;
}) {
  if (brands.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Výkon podle brandů</CardTitle>
        <CardDescription>
          Účty jsou unikátní obchodní účty (sdílený účet se počítá jednou) a
          spolu s dostupnými leady jde o stav k dnešnímu dni; ostatní hodnoty
          jsou za zvolené období. Poměr bez definovaného jmenovatele se zobrazuje
          jako pomlčka, nikdy jako nula.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="px-5 py-2.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Brand
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Účty
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Dostupné
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Osloveno
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Odpovědi
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Zájem
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Schůzky
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Klienti
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground" title="odpovědi ÷ osloveno">
                  Reply rate
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground" title="zájem ÷ odpovědi">
                  Interest
                </th>
                <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground" title="schůzky ÷ zájem">
                  Meeting
                </th>
                <th scope="col" className="px-5 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground" title="klienti ÷ schůzky">
                  Win rate
                </th>
              </tr>
            </thead>
            <tbody>
              {brands.map((brand) => {
                const notStarted = !brand.hasLeadSheet;
                return (
                  <tr
                    key={brand.brandId}
                    className={
                      activeBrandId === brand.brandId
                        ? "border-b border-border bg-primary/5 last:border-0"
                        : "border-b border-border last:border-0"
                    }
                  >
                    <th scope="row" className="px-5 py-3 text-left font-medium">
                      <span className="flex flex-wrap items-center gap-2">
                        {brand.displayName}
                        {notStarted ? (
                          <Badge variant="secondary">outreach nezahájen</Badge>
                        ) : null}
                        {!brand.hasMailbox ? (
                          <Badge variant="outline">bez mailboxu</Badge>
                        ) : null}
                      </span>
                    </th>
                    <td className="px-3 py-3 text-right tabular">{num(brand.stock.accounts.uniqueAccounts)}</td>
                    <td className="px-3 py-3 text-right tabular">{num(brand.stock.availableBrandLeads)}</td>
                    <td className="px-3 py-3 text-right tabular">{num(brand.flow.contacted)}</td>
                    <td className="px-3 py-3 text-right tabular">{num(brand.flow.replies)}</td>
                    <td className="px-3 py-3 text-right tabular">{num(brand.flow.interested)}</td>
                    <td className="px-3 py-3 text-right tabular">{num(brand.flow.meetingsBooked)}</td>
                    <td className="px-3 py-3 text-right tabular font-medium">{num(brand.flow.clientsWon)}</td>
                    <td className="px-3 py-3 text-right tabular" title={rateExplanation(brand.rates.replyRate)}>
                      {pct(brand.rates.replyRate.value)}
                    </td>
                    <td className="px-3 py-3 text-right tabular" title={rateExplanation(brand.rates.interestRate)}>
                      {pct(brand.rates.interestRate.value)}
                    </td>
                    <td className="px-3 py-3 text-right tabular" title={rateExplanation(brand.rates.meetingRate)}>
                      {pct(brand.rates.meetingRate.value)}
                    </td>
                    <td className="px-5 py-3 text-right tabular" title={rateExplanation(brand.rates.winRate)}>
                      {pct(brand.rates.winRate.value)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
