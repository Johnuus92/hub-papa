import { SAVING_CATEGORIES } from "./defaults";
import type { BudgetCategory, BudgetData, HubState, Transaction, TxnKind } from "./types";

export const MONTHS = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
  "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
];

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
export const formatEur = (n: number) => eur.format(n);

/** "2026-12" */
export const monthKey = (d: string) => d.slice(0, 7);

export function todayIso() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface Totals {
  entrate: number;
  spese: number;
  risparmi: number; // messi da parte
  saldo: number; // quello che resta: entrate meno spese e risparmi
  quota: number | null; // risparmi in percentuale delle entrate
}

export function totals(txns: Transaction[]): Totals {
  let entrate = 0;
  let spese = 0;
  let risparmi = 0;
  for (const t of txns) {
    if (t.kind === "entrata") entrate += t.amount;
    else if (t.kind === "risparmio") risparmi += t.amount;
    else spese += t.amount;
  }
  return { entrate, spese, risparmi, saldo: entrate - spese - risparmi, quota: entrate > 0 ? (risparmi / entrate) * 100 : null };
}

export const KINDS: TxnKind[] = ["spesa", "entrata", "risparmio"];
export const KIND_LABEL: Record<TxnKind, string> = { spesa: "Spesa", entrata: "Entrata", risparmio: "Risparmio" };
export const KIND_PLURAL: Record<TxnKind, string> = { spesa: "Spese", entrata: "Entrate", risparmio: "Risparmi" };
/** «Spesa registrata», «Risparmio registrato». */
export const recorded = (k: TxnKind) => `${KIND_LABEL[k]} registrat${k === "risparmio" ? "o" : "a"}`;
export const percent = (n: number) => `${n.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;

export function inMonth(txns: Transaction[], ym: string) {
  return txns.filter((t) => monthKey(t.date) === ym);
}

export function inYear(txns: Transaction[], year: number) {
  const y = String(year);
  return txns.filter((t) => t.date.startsWith(y));
}

export function byCategory(data: BudgetData, txns: Transaction[], kind: TxnKind) {
  const sums = new Map<string, number>();
  for (const t of txns) if (t.kind === kind) sums.set(t.categoryId, (sums.get(t.categoryId) ?? 0) + t.amount);
  return data.categories
    .filter((c) => c.kind === kind)
    .map((c) => ({ category: c, total: sums.get(c.id) ?? 0 }))
    .filter((r) => r.total > 0 || (kind === "spesa" && r.category.monthlyLimit))
    .sort((a, b) => b.total - a.total);
}

/** Categoria degli abbonamenti: quella dell'hub o una creata a mano con quel nome. */
export const isSubCategory = (c?: BudgetCategory) => !!c && c.kind === "spesa" && (c.id === "abbonamenti" || /^abbonament[oi]\b/i.test(c.name.trim()));

/** Come chiamare un movimento: nome dell'abbonamento, nota o categoria. */
export const txnTitle = (t: Transaction, category?: string) => t.name || t.note || category || KIND_LABEL[t.kind];

/** Aggiunge le categorie nuove a chi usava già l'hub: ognuna una volta sola, così se poi la togli non torna. */
export function ensureCategories(state: HubState): HubState {
  const v = state.budget.catVersion ?? 0;
  let s = state;
  if (v < 1) s = addSubCategory(s);
  if (v < 2) {
    const ids = new Set(s.budget.categories.map((c) => c.id));
    s = { ...s, budget: { ...s.budget, categories: [...s.budget.categories, ...SAVING_CATEGORIES.filter((c) => !ids.has(c.id))], catVersion: 2 } };
  }
  return s;
}

/** «Abbonamenti», in cui vanno anche gli abbonamenti già nel calendario. */
function addSubCategory(state: HubState): HubState {
  const b = state.budget;
  let cats = b.categories;
  let sub = cats.find(isSubCategory);
  if (!sub) {
    sub = { id: "abbonamenti", name: "Abbonamenti", kind: "spesa", monthlyLimit: null };
    const at = cats.findIndex((c) => c.id === "bollette") + 1 || cats.length;
    cats = [...cats.slice(0, at), sub, ...cats.slice(at)];
  }
  const id = sub.id;
  return {
    ...state,
    budget: { ...b, categories: cats },
    notifications: { ...state.notifications, deadlines: state.notifications.deadlines.map((d) => (d.plan?.type === "abbonamento" ? { ...d, plan: { ...d.plan, categoryId: id } } : d)) },
  };
}

/* ---------- CSV ---------- */

const HEADER = "data;tipo;categoria;importo;nota;nome";

function csvCell(v: string) {
  return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(data: BudgetData, txns: Transaction[]) {
  const names = new Map(data.categories.map((c) => [c.id, c.name]));
  const rows = [...txns]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) =>
      [t.date, t.kind, names.get(t.categoryId) ?? "", t.amount.toFixed(2).replace(".", ","), t.note, t.name ?? ""]
        .map(csvCell)
        .join(";"),
    );
  return "﻿" + [HEADER, ...rows].join("\n");
}

function splitCsvLine(line: string, sep: string) {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Accetta "1.234,56", "1234.56", "-45,00". */
export function parseAmount(raw: string) {
  let s = raw.replace(/[€\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

/** Accetta 2026-12-09, 09/12/2026, 9-12-2026. */
export function parseDate(raw: string) {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const it = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (it) {
    const y = it[3].length === 2 ? `20${it[3]}` : it[3];
    return `${y}-${it[2].padStart(2, "0")}-${it[1].padStart(2, "0")}`;
  }
  return null;
}

export interface ImportRow {
  date: string;
  kind: TxnKind;
  categoryName: string;
  amount: number;
  note: string;
  name: string;
}

/**
 * Legge il CSV dell'hub (data;tipo;categoria;importo;nota;nome).
 * Se manca la colonna tipo, un importo negativo è una spesa e uno positivo un'entrata.
 */
export function parseCsv(text: string): { rows: ImportRow[]; skipped: number } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { rows: [], skipped: 0 };
  const sep = lines[0].includes(";") ? ";" : ",";
  const head = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col("data");
  const iKind = col("tipo");
  const iCat = col("categoria");
  const iAmt = col("importo", "ammontare", "amount");
  const iNote = col("nota", "descrizione", "causale");
  const iName = head.indexOf("nome");
  if (iDate < 0 || iAmt < 0) return { rows: [], skipped: lines.length - 1 };

  const rows: ImportRow[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const c = splitCsvLine(line, sep);
    const date = parseDate(c[iDate] ?? "");
    const amt = parseAmount(c[iAmt] ?? "");
    if (!date || !Number.isFinite(amt) || amt === 0) { skipped++; continue; }
    const kindCell = iKind >= 0 ? (c[iKind] ?? "").toLowerCase() : "";
    const kind: TxnKind = kindCell.startsWith("entr") ? "entrata" : kindCell.startsWith("spes") ? "spesa" : /^(risp|invest)/.test(kindCell) ? "risparmio" : amt < 0 ? "spesa" : "entrata";
    rows.push({
      date,
      kind,
      categoryName: iCat >= 0 ? c[iCat] ?? "" : "",
      amount: Math.abs(amt),
      note: iNote >= 0 ? c[iNote] ?? "" : "",
      name: iName >= 0 ? c[iName] ?? "" : "",
    });
  }
  return { rows, skipped };
}
