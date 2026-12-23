"use client";

import { useState } from "react";
import { MONTHS, formatEur, type Totals } from "@/lib/budget";

/** Barre affiancate entrate/spese (e risparmi, se ce ne sono) per mese, con tooltip al passaggio e vista tabella. */
export default function YearChart({ months }: { months: Totals[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...months.flatMap((m) => [m.entrate, m.spese, m.risparmi]));
  const saves = months.some((m) => m.risparmi > 0);
  const bar = saves ? "w-[28%]" : "w-[38%]";
  const H = 180;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-4" aria-hidden={table}>
          <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-series-1" />Entrate</span>
          <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-series-2" />Spese</span>
          {saves && <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-series-3" />Risparmi</span>}
        </div>
        <button className="btn py-1" onClick={() => setTable((v) => !v)}>{table ? "Mostra grafico" : "Mostra tabella"}</button>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right tabular-nums">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="py-2 text-left font-medium">Mese</th>
                <th className="py-2 font-medium">Entrate</th>
                <th className="py-2 font-medium">Spese</th>
                {saves && <th className="py-2 font-medium">Risparmi</th>}
                <th className="py-2 font-medium">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className="py-1 text-left">{MONTHS[i]}</td>
                  <td className="py-1">{formatEur(m.entrate)}</td>
                  <td className="py-1">{formatEur(m.spese)}</td>
                  {saves && <td className="py-1">{formatEur(m.risparmi)}</td>}
                  <td className={`py-1 ${m.saldo < 0 ? "text-critical" : ""}`}>{formatEur(m.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <div className="grid grid-cols-12 items-end gap-1 border-b border-line" style={{ height: H }} role="img" aria-label={saves ? "Entrate, spese e risparmi per mese" : "Entrate e spese per mese"}>
            {months.map((m, i) => (
              <div
                key={i}
                className={`flex h-full items-end justify-center gap-[2px] rounded-t ${hover === i ? "bg-hover" : ""}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <div className={`${bar} max-w-5 rounded-t-[4px] bg-series-1`} style={{ height: `${(m.entrate / max) * 100}%` }} />
                <div className={`${bar} max-w-5 rounded-t-[4px] bg-series-2`} style={{ height: `${(m.spese / max) * 100}%` }} />
                {saves && <div className={`${bar} max-w-5 rounded-t-[4px] bg-series-3`} style={{ height: `${(m.risparmi / max) * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-12 gap-1 pt-1 text-center text-[0.8em] text-muted">
            {MONTHS.map((n) => <span key={n}>{n.slice(0, 3)}</span>)}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-3 py-2 text-[0.9em] shadow-md"
              style={{ left: `clamp(0px, calc(${((hover + 0.5) / 12) * 100}% - 80px), calc(100% - 170px))` }}
            >
              <div className="font-semibold">{MONTHS[hover]}</div>
              <div className="flex items-center gap-2 tabular-nums"><span className="inline-block h-2 w-2 rounded-sm bg-series-1" />Entrate {formatEur(months[hover].entrate)}</div>
              <div className="flex items-center gap-2 tabular-nums"><span className="inline-block h-2 w-2 rounded-sm bg-series-2" />Spese {formatEur(months[hover].spese)}</div>
              {saves && <div className="flex items-center gap-2 tabular-nums"><span className="inline-block h-2 w-2 rounded-sm bg-series-3" />Risparmi {formatEur(months[hover].risparmi)}</div>}
              <div className="tabular-nums">Saldo {formatEur(months[hover].saldo)}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
