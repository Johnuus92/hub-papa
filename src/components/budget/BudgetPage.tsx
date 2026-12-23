"use client";

import { useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { MONTHS, byCategory, inMonth, inYear, todayIso, totals } from "@/lib/budget";
import StatTiles from "./StatTiles";
import TxnForm from "./TxnForm";
import TxnList from "./TxnList";
import CategoryBreakdown from "./CategoryBreakdown";
import YearChart from "./YearChart";
import CategoryManager from "./CategoryManager";
import CsvTools from "./CsvTools";
import PaymentsCalendar from "./PaymentsCalendar";

type View = "mese" | "anno" | "calendario" | "categorie";

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function BudgetPage() {
  const { state } = useHub();
  const data = state.budget;
  const [view, setView] = useState<View>("mese");
  const [ym, setYm] = useState(() => todayIso().slice(0, 7));
  const year = Number(ym.slice(0, 4));

  const monthTxns = useMemo(() => inMonth(data.transactions, ym), [data.transactions, ym]);
  const prevMonthTxns = useMemo(() => inMonth(data.transactions, shiftMonth(ym, -1)), [data.transactions, ym]);
  const yearTxns = useMemo(() => inYear(data.transactions, year), [data.transactions, year]);
  const prevYearTxns = useMemo(() => inYear(data.transactions, year - 1), [data.transactions, year]);
  const monthly = useMemo(
    () => MONTHS.map((_, i) => totals(inMonth(yearTxns, `${year}-${String(i + 1).padStart(2, "0")}`))),
    [yearTxns, year],
  );

  const [y, m] = ym.split("-").map(Number);
  const periodLabel = view === "anno" ? String(year) : `${MONTHS[m - 1]} ${y}`;
  const txns = view === "anno" ? yearTxns : monthTxns;

  return (
    <div className="page flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Budget familiare</h1>
        <div className="flex gap-2" role="tablist" aria-label="Vista">
          {(["mese", "anno", "calendario", "categorie"] as const).map((v) => (
            <button key={v} role="tab" data-tour={v === "calendario" ? "budget-calendario" : undefined} aria-selected={view === v} className={`chip ${view === v ? "chip-active" : ""}`} onClick={() => setView(v)}>
              {v === "mese" ? "Mese" : v === "anno" ? "Anno" : v === "calendario" ? "Abbonamenti e pagamenti" : "Categorie e limiti"}
            </button>
          ))}
        </div>
      </header>

      {view === "categorie" ? (
        <section className="card"><CategoryManager /></section>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <button className="btn-icon h-10 w-10" onClick={() => setYm(shiftMonth(ym, view === "anno" ? -12 : -1))} aria-label="Periodo precedente">◀</button>
            <div className="min-w-48 text-center text-[1.3em] font-semibold">{periodLabel}</div>
            <button className="btn-icon h-10 w-10" onClick={() => setYm(shiftMonth(ym, view === "anno" ? 12 : 1))} aria-label="Periodo successivo">▶</button>
            <button className="btn py-1" onClick={() => setYm(todayIso().slice(0, 7))}>Oggi</button>
          </div>

          {view === "calendario" ? <PaymentsCalendar ym={ym} /> : (
          <>
          <StatTiles
            t={totals(txns)}
            compare={
              view === "anno"
                ? { label: `${year - 1}`, t: totals(prevYearTxns) }
                : { label: "Mese prima", t: totals(prevMonthTxns) }
            }
          />

          <TxnForm />

          {view === "anno" && (
            <section className="card">
              <h2 className="mb-3 text-[1.15em] font-semibold">Andamento {year}</h2>
              <YearChart months={monthly} />
            </section>
          )}

          <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
            <section className="card">
              <h2 className="mb-3 text-[1.15em] font-semibold">Spese per categoria</h2>
              <CategoryBreakdown rows={byCategory(data, txns, "spesa")} months={view === "anno" ? 12 : 1} showLimits />
            </section>
            <section className="card">
              <h2 className="mb-3 text-[1.15em] font-semibold">Entrate per categoria</h2>
              <CategoryBreakdown rows={byCategory(data, txns, "entrata")} months={1} showLimits={false} />
            </section>
            <section className="card">
              <h2 className="mb-3 text-[1.15em] font-semibold">Risparmi per categoria</h2>
              <CategoryBreakdown rows={byCategory(data, txns, "risparmio")} months={1} showLimits={false} />
            </section>
          </div>

          <section className="card">
            <h2 className="mb-3 text-[1.15em] font-semibold">Movimenti</h2>
            <TxnList txns={txns} periodLabel={periodLabel} />
          </section>

          <section className="card">
            <h2 className="mb-3 text-[1.15em] font-semibold">Excel e CSV</h2>
            <CsvTools periodTxns={txns} periodLabel={periodLabel.replace(" ", "-").toLowerCase()} />
          </section>
          </>
          )}
        </>
      )}
    </div>
  );
}
