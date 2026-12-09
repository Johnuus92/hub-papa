"use client";

import { formatEur } from "@/lib/budget";
import type { BudgetCategory } from "@/lib/types";

interface Row {
  category: BudgetCategory;
  total: number;
}

/** Barre orizzontali per categoria; per le spese mostra il limite (mensile × mesi). */
export default function CategoryBreakdown({ rows, months, showLimits }: { rows: Row[]; months: number; showLimits: boolean }) {
  if (rows.length === 0) return <p className="text-muted">Nessun dato in questo periodo.</p>;
  const max = Math.max(
    ...rows.map((r) => Math.max(r.total, showLimits && r.category.monthlyLimit ? r.category.monthlyLimit * months : 0)),
  );
  const grand = rows.reduce((a, r) => a + r.total, 0);

  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ category: c, total }) => {
        const limit = showLimits && c.monthlyLimit ? c.monthlyLimit * months : null;
        const over = limit !== null && total > limit;
        const pct = grand > 0 ? (total / grand) * 100 : 0;
        return (
          <li key={c.id}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-medium">{c.name}</span>
              <span className="tabular-nums">
                {formatEur(total)}
                <span className="ml-2 text-[0.85em] text-muted">{pct.toLocaleString("it-IT", { maximumFractionDigits: 0 })}%</span>
              </span>
            </div>
            <div className="relative h-3 rounded-r bg-hover" title={`${c.name}: ${formatEur(total)}${limit ? ` su ${formatEur(limit)}` : ""}`}>
              <div className="h-3 rounded-r-[4px] bg-series-1" style={{ width: `${max > 0 ? (total / max) * 100 : 0}%` }} />
              {limit !== null && (
                <div
                  className="absolute top-[-3px] h-[18px] w-[2px] bg-foreground"
                  style={{ left: `calc(${(limit / max) * 100}% - 1px)` }}
                  aria-hidden
                />
              )}
            </div>
            {limit !== null && (
              <div className={`mt-1 text-[0.85em] ${over ? "font-semibold text-critical" : "text-muted"}`}>
                {over ? `⚠ Limite superato di ${formatEur(total - limit)}` : `Restano ${formatEur(limit - total)} su ${formatEur(limit)}`}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
