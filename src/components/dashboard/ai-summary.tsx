"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw, Sparkles, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { generateDailySummary, type Snapshot } from "@/lib/assistant";

function renderInline(text: string) {
  // tiny **bold** renderer
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-semibold text-foreground">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

export function AiSummary({ snapshot }: { snapshot: Snapshot }) {
  const [seed, setSeed] = React.useState(0);
  const summary = React.useMemo(
    () => generateDailySummary(snapshot),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, seed],
  );

  return (
    <Card className="relative overflow-hidden border-primary/20">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30">
              <Sparkles className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="text-sm font-semibold">Denní AI shrnutí</p>
              <p className="text-xs text-muted-foreground">
                Vygenerováno z tvé sledované aktivity
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setSeed((s) => s + 1)}
            aria-label="Přegenerovat"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        <p className="mt-4 text-[15px] font-medium text-balance">
          {summary.headline}
        </p>

        <ul className="mt-3 space-y-1.5">
          {summary.bullets.map((b, i) => (
            <li key={i} className="text-sm leading-relaxed text-muted-foreground">
              {renderInline(b)}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
          <Target className="h-4 w-4 shrink-0 text-primary" />
          <p className="text-sm">
            <span className="font-medium text-primary">Dnešní priorita: </span>
            {summary.focus}
          </p>
        </div>

        <Button asChild variant="ghost" size="sm" className="mt-3 -ml-2">
          <Link href="/assistant">
            Zeptat se asistenta <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
