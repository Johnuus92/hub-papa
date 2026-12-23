"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { KINDS, KIND_PLURAL, parseAmount } from "@/lib/budget";
import { NO_FILTER, isFiltering, type TxnFilter } from "@/lib/txn-filter";
import type { BudgetCategory } from "@/lib/types";

const euro = (v: string) => {
  const n = v.trim() ? parseAmount(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Ricerca e filtri sopra l'elenco dei movimenti. */
export default function TxnFilters({ f, onChange, categories, names, periodLabel }: { f: TxnFilter; onChange: (f: TxnFilter) => void; categories: BudgetCategory[]; names: string[]; periodLabel: string }) {
  const set = (p: Partial<TxnFilter>) => onChange({ ...f, ...p });
  const [round, setRound] = useState(0); // «Togli i filtri» svuota anche i campi importo
  const kinds = KINDS.filter((k) => !f.kind || k === f.kind);
  return (
    <div className="mb-4 flex flex-col gap-3" role="search" aria-label="Filtra i movimenti">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className="input min-w-56 flex-1" placeholder="Cerca per nome, nota, categoria o importo" value={f.q} onChange={(e) => set({ q: e.target.value })} aria-label="Cerca nei movimenti" />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mostra">
          {(["", ...KINDS] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={f.kind === k} className={`chip ${f.kind === k ? "chip-active" : ""}`}
              onClick={() => set({ kind: k, name: "", categoryId: k && categories.find((c) => c.id === f.categoryId)?.kind !== k ? "" : f.categoryId })}>{k ? KIND_PLURAL[k] : "Tutti"}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto max-w-full" value={f.categoryId} onChange={(e) => set({ categoryId: e.target.value, name: "" })} aria-label="Filtra per categoria">
          <option value="">Tutte le categorie</option>
          {kinds.map((k) => (
            <optgroup key={k} label={KIND_PLURAL[k]}>
              {categories.filter((c) => c.kind === k).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
        <select className="input w-auto max-w-60" value={f.name} onChange={(e) => set({ name: e.target.value })} disabled={!names.length} aria-label="Filtra per nome">
          <option value="">Tutti i nomi</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select className="input w-auto" value={f.range} onChange={(e) => set({ range: e.target.value as TxnFilter["range"] })} aria-label="Periodo in cui cercare">
          <option value="periodo">Solo {periodLabel}</option>
          <option value="tutto">Tutti i periodi</option>
          <option value="date">Scegli le date</option>
        </select>
        {f.range === "date" && (
          <>
            <input type="date" className="input w-auto" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="Dal giorno" />
            <input type="date" className="input w-auto" value={f.to} onChange={(e) => set({ to: e.target.value })} aria-label="Al giorno" />
          </>
        )}
        <span key={round} className="flex gap-2">
          <input className="input w-28 text-right tabular-nums" inputMode="decimal" placeholder="Da €" onChange={(e) => set({ min: euro(e.target.value) })} aria-label="Importo minimo in euro" />
          <input className="input w-28 text-right tabular-nums" inputMode="decimal" placeholder="A €" onChange={(e) => set({ max: euro(e.target.value) })} aria-label="Importo massimo in euro" />
        </span>
        {isFiltering(f) && <button type="button" className="btn py-1" onClick={() => { onChange(NO_FILTER); setRound((n) => n + 1); }}><X size={15} aria-hidden /> Togli i filtri</button>}
      </div>
    </div>
  );
}
