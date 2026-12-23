"use client";

import { useState, type ChangeEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { parseCsv, toCsv } from "@/lib/budget";
import type { BudgetCategory, Transaction } from "@/lib/types";

export default function CsvTools({ periodTxns, periodLabel }: { periodTxns: Transaction[]; periodLabel: string }) {
  const { state, update } = useHub();
  const [msg, setMsg] = useState("");

  function download(txns: Transaction[], name: string) {
    const blob = new Blob([toCsv(state.budget, txns)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const { rows, skipped } = parseCsv(await file.text());
    if (rows.length === 0) {
      setMsg("Nessun movimento riconosciuto. Servono almeno le colonne “data” e “importo”.");
      return;
    }
    update((s) => {
      const cats: BudgetCategory[] = [...s.budget.categories];
      const find = (name: string, kind: Transaction["kind"]) => {
        const n = name.trim() || { spesa: "Altre spese", entrata: "Altre entrate", risparmio: "Altri risparmi" }[kind];
        let c = cats.find((x) => x.kind === kind && x.name.toLowerCase() === n.toLowerCase());
        if (!c) {
          c = { id: newId(), name: n, kind, monthlyLimit: null };
          cats.push(c);
        }
        return c.id;
      };
      const added: Transaction[] = rows.map((r) => ({
        id: newId(),
        date: r.date,
        kind: r.kind,
        categoryId: find(r.categoryName, r.kind),
        amount: r.amount,
        note: r.note,
        ...(r.name ? { name: r.name } : {}),
      }));
      return { ...s, budget: { ...s.budget, categories: cats, transactions: [...s.budget.transactions, ...added] } };
    });
    setMsg(`Importati ${rows.length} movimenti${skipped ? `, ${skipped} righe ignorate` : ""}.`);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => download(periodTxns, `budget-${periodLabel}.csv`)}>Esporta {periodLabel}</button>
        <button className="btn" onClick={() => download(state.budget.transactions, "budget-completo.csv")}>Esporta tutto</button>
        <label className="btn cursor-pointer">
          Importa CSV
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={importFile} />
        </label>
      </div>
      <p className="text-[0.9em] text-muted">
        Il CSV si apre in Excel. Per importare servono le colonne <em>data</em> e <em>importo</em>; <em>tipo</em>, <em>categoria</em>, <em>nota</em> e <em>nome</em> sono facoltative.
        Il tipo può essere spesa, entrata o risparmio. Senza la colonna tipo, gli importi negativi diventano spese.
      </p>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
