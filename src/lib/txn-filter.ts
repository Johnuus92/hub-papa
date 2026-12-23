import { KIND_LABEL } from "./budget";
import type { BudgetData, Transaction, TxnKind } from "./types";

/** Filtri dell'elenco dei movimenti (sito e iPhone). */
export interface TxnFilter {
  q: string;
  kind: TxnKind | "";
  categoryId: string; // "" = tutte
  name: string; // "" = tutti; maiuscole e accenti non contano
  min: number | null; // euro
  max: number | null;
  range: "periodo" | "tutto" | "date"; // periodo = il mese o l'anno aperto
  from: string; // solo con range "date"; vuoto = senza limite
  to: string;
}

export const NO_FILTER: TxnFilter = { q: "", kind: "", categoryId: "", name: "", min: null, max: null, range: "periodo", from: "", to: "" };

/** Quanti filtri sono attivi, senza contare il testo cercato. */
export const activeFilters = (f: TxnFilter) => [f.kind, f.categoryId, f.name, f.min !== null || f.max !== null, f.range !== "periodo"].filter(Boolean).length;
export const isFiltering = (f: TxnFilter) => !!f.q.trim() || activeFilters(f) > 0;

const fold = (x: string) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Movimenti che rispettano tutti i filtri, dal più recente. `period` sono quelli del mese o dell'anno aperto. */
export function filterTxns(data: BudgetData, period: Transaction[], f: TxnFilter): Transaction[] {
  const cats = new Map(data.categories.map((c) => [c.id, c.name]));
  const name = fold(f.name.trim());
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  return (f.range === "periodo" ? period : data.transactions)
    .filter((t) => {
      if (f.kind && t.kind !== f.kind) return false;
      if (f.categoryId && t.categoryId !== f.categoryId) return false;
      if (name && fold((t.name ?? "").trim()) !== name) return false;
      if (f.min !== null && t.amount < f.min) return false;
      if (f.max !== null && t.amount > f.max) return false;
      if (f.range === "date" && ((f.from && t.date < f.from) || (f.to && t.date > f.to))) return false;
      if (!words.length) return true;
      // l'importo si trova sia come «1.250,50» sia come «1250,50»
      const text = fold([t.name, t.note, cats.get(t.categoryId), KIND_LABEL[t.kind], t.amount.toLocaleString("it-IT", { minimumFractionDigits: 2, useGrouping: "always" }), t.amount.toFixed(2).replace(".", ",")].filter(Boolean).join(" "));
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Nomi tra cui scegliere: quelli dei movimenti nel periodo, tipo e categoria scelti, in ordine alfabetico. */
export function filterNames(data: BudgetData, period: Transaction[], f: TxnFilter): string[] {
  const names = new Map<string, string>();
  for (const t of filterTxns(data, period, { ...f, q: "", name: "", min: null, max: null })) {
    const n = t.name?.trim();
    if (n && !names.has(fold(n))) names.set(fold(n), n);
  }
  // quello scelto resta nell'elenco con la sua grafia, anche se cambi periodo
  if (f.name) names.set(fold(f.name.trim()), f.name);
  return [...names.values()].sort((a, b) => a.localeCompare(b, "it"));
}

/** «3 movimenti»: quanti sono. */
export const countLabel = (n: number) => (n === 1 ? "1 movimento" : `${n} movimenti`);
