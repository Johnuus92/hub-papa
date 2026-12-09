export type ModuleSize = "piccolo" | "grande";

export interface ModuleSlot {
  id: string; // id del modulo nel registro
  visible: boolean;
  size: ModuleSize;
}

export interface QuickLink {
  id: string;
  label: string;
  url: string;
}

export interface Reminder {
  id: string;
  text: string;
  due: string | null; // ISO date-time locale, es. "2026-12-10T09:30"
  done: boolean;
  notified?: boolean;
}

export type TxnKind = "entrata" | "spesa";

export interface BudgetCategory {
  id: string;
  name: string;
  kind: TxnKind;
  monthlyLimit: number | null; // solo per le spese
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  kind: TxnKind;
  categoryId: string;
  amount: number; // sempre positivo
  note: string;
}

export interface BudgetData {
  categories: BudgetCategory[];
  transactions: Transaction[];
}

export type FontScale = "normale" | "grande" | "molto-grande";
export type Theme = "chiaro" | "scuro";
export type SearchEngine = "google" | "duckduckgo" | "bing";

export interface HubState {
  version: 1;
  layout: ModuleSlot[];
  links: QuickLink[];
  reminders: Reminder[];
  notes: string;
  budget: BudgetData;
  settings: {
    theme: Theme;
    fontScale: FontScale;
    searchEngine: SearchEngine;
    userName: string;
  };
  updatedAt: number;
}
