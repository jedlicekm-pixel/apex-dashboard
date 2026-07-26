import * as React from "react";
import {
  Building2,
  CalendarCheck,
  Handshake,
  Inbox,
  MailCheck,
  Sparkles,
  Target,
} from "lucide-react";
import type { DashboardSnapshot } from "@/server/dashboard/contract";
import { periodChangePct } from "@/server/dashboard/derive";
import { num } from "./format";
import { MetricCard } from "./metric-card";

const STOCK_CONTEXT = "stav k dnešnímu dni";
const FLOW_CONTEXT = "za zvolené období";

/**
 * The seven headline KPIs.
 *
 * Stock vs flow is spelled out on every card, because "účty" is a position and
 * "osloveno" is a sum over the period — mixing the two is the classic way a
 * dashboard starts lying.
 *
 * A period-over-period change is rendered ONLY when the dataset actually
 * contains a full preceding window of the same length. For the 12-month period
 * no such window exists, so no change is shown anywhere.
 */
export function KpiGrid({ snapshot }: { snapshot: DashboardSnapshot }) {
  const totals = snapshot.totals;
  if (!totals) return null;

  const { stock, current, previous } = totals;
  const changeTitle = snapshot.period.hasComparablePreviousPeriod
    ? `Srovnání s předchozím stejně dlouhým obdobím (${snapshot.period.months} měsíců před ${snapshot.period.fromMonth}).`
    : undefined;

  const change = (key: keyof typeof current) =>
    previous ? periodChangePct(current[key], previous[key]) : null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
      {/*
        The headline figure is UNIQUE accounts. The assignment count and the
        multi-owner count are spelled out in the hint, because one account can be
        worked by several owners and the two numbers are genuinely different.
      */}
      <MetricCard
        label="Obchodní účty"
        value={stock.accounts.uniqueAccounts}
        hint={
          `Unikátní obchodní účty. ${num(stock.accounts.assignedAccounts)} přiřazení ` +
          `účet–owner, z toho ${num(stock.accounts.multiOwnerAccounts)} účtů má víc ownerů ` +
          `(v celkovém počtu se každý počítá jen jednou).`
        }
        icon={Building2}
        accent="245 80% 66%"
        contextLabel={STOCK_CONTEXT}
      />
      <MetricCard
        label="Dostupné leady"
        value={stock.availableBrandLeads}
        hint="Validní neoslovené brandové leady. Bez neplatných, blokovaných a duplicitních kombinací firma × brand."
        icon={Target}
        accent="190 80% 55%"
        contextLabel={STOCK_CONTEXT}
      />
      <MetricCard
        label="Osloveno"
        value={current.contacted}
        hint="Leady, kterým byl v období odeslán první e-mail."
        icon={MailCheck}
        accent="245 80% 66%"
        changePct={change("contacted")}
        changeTitle={changeTitle}
        contextLabel={FLOW_CONTEXT}
      />
      <MetricCard
        label="Odpovědi"
        value={current.replies}
        hint="Skutečné lidské odpovědi. Automatické odpovědi, out-of-office a bounce se nepočítají."
        icon={Inbox}
        accent="38 95% 58%"
        changePct={change("replies")}
        changeTitle={changeTitle}
        contextLabel={FLOW_CONTEXT}
      />
      <MetricCard
        label="Projevený zájem"
        value={current.interested}
        hint="Odpovědi s reálným obchodním zájmem. Odpověď sama zájem neznamená."
        icon={Sparkles}
        accent="280 70% 68%"
        changePct={change("interested")}
        changeTitle={changeTitle}
        contextLabel={FLOW_CONTEXT}
      />
      <MetricCard
        label="Domluvené schůzky"
        value={current.meetingsBooked}
        hint="Potvrzené termíny schůzek. Domluvená schůzka není uzavřený klient."
        icon={CalendarCheck}
        accent="152 58% 48%"
        changePct={change("meetingsBooked")}
        changeTitle={changeTitle}
        contextLabel={FLOW_CONTEXT}
      />
      <MetricCard
        label="Získaní klienti"
        value={current.clientsWon}
        hint="Písemně potvrzená placená spolupráce, objednávka nebo smlouva."
        icon={Handshake}
        accent="152 58% 48%"
        changePct={change("clientsWon")}
        changeTitle={changeTitle}
        contextLabel={FLOW_CONTEXT}
      />
    </div>
  );
}
