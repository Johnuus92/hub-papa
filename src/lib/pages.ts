import type { ColumnType, CustomPage, PageBlock, PageColumn } from "./types";

/** Pagine personali: modelli pronti, creazione dei blocchi e controllo di ciò che arriva dall'IA. */

const rid = () => Math.random().toString(36).slice(2, 10);
export const COLUMN_TYPES: [ColumnType, string][] = [["testo", "Testo"], ["numero", "Numero"], ["euro", "Euro"], ["data", "Data"], ["si-no", "Sì/No"], ["scelta", "Scelta"]];

export function col(name: string, type: ColumnType = "testo", options?: string[]): PageColumn {
  return { id: rid(), name, type, ...(type === "scelta" ? { options: options?.length ? options : ["A", "B"] } : {}) };
}
export function block(kind: PageBlock["kind"]): PageBlock {
  const id = rid();
  switch (kind) {
    case "titolo":
      return { id, kind, text: "" };
    case "testo":
      return { id, kind, text: "" };
    case "lista":
      return { id, kind, items: [] };
    case "link":
      return { id, kind, url: "", label: "" };
    case "tabella":
      return { id, kind, columns: [col("Nome"), col("Note")], rows: [] };
  }
}
export function newPage(p: Partial<CustomPage> = {}): CustomPage {
  return { id: rid(), title: "", icon: "📄", blocks: [], inMenu: true, createdAt: Date.now(), updatedAt: Date.now(), ...p };
}

const table = (cols: PageColumn[]): PageBlock => ({ id: rid(), kind: "tabella", columns: cols, rows: [] });
const text = (t: string): PageBlock => ({ id: rid(), kind: "testo", text: t });
const list = (items: string[]): PageBlock => ({ id: rid(), kind: "lista", items: items.map((x) => ({ id: rid(), text: x, done: false })) });

/** Modelli pronti (anche usati senza IA, scegliendo quello che somiglia di più alla richiesta). */
export const TEMPLATES: { key: string; words: string[]; make: () => Omit<CustomPage, "id" | "createdAt" | "updatedAt" | "inMenu"> }[] = [
  {
    key: "Diario della pressione",
    words: ["pressione", "salute", "glicemia", "battiti", "medico", "misurazion"],
    make: () => ({ title: "Diario della pressione", icon: "🩺", blocks: [text("Misurazioni da mostrare al medico."), table([col("Data", "data"), col("Ora"), col("Massima", "numero"), col("Minima", "numero"), col("Battiti", "numero"), col("Note")])] }),
  },
  {
    key: "Libri letti e da leggere",
    words: ["libri", "libro", "lettur", "leggere"],
    make: () => ({ title: "Libri", icon: "📚", blocks: [table([col("Titolo"), col("Autore"), col("Stato", "scelta", ["Da leggere", "In lettura", "Letto"]), col("Voto", "numero"), col("Note")])] }),
  },
  {
    key: "Auto: manutenzione e scadenze",
    words: ["auto", "macchina", "tagliando", "gomme", "bollo", "revisione", "moto"],
    make: () => ({ title: "Auto", icon: "🚗", blocks: [text("Tagliandi, gomme, revisioni e spese."), table([col("Data", "data"), col("Intervento"), col("Km", "numero"), col("Costo", "euro"), col("Officina")])] }),
  },
  {
    key: "Viaggio",
    words: ["viaggio", "vacanza", "valigia", "itinerario", "trip"],
    make: () => ({ title: "Viaggio", icon: "✈️", blocks: [{ id: rid(), kind: "titolo", text: "Da portare" }, list(["Documenti", "Caricabatterie", "Medicine"]), { id: rid(), kind: "titolo", text: "Programma" }, table([col("Giorno", "data"), col("Cosa"), col("Dove"), col("Prenotato", "si-no"), col("Costo", "euro")])] }),
  },
  {
    key: "Contatti utili",
    words: ["contatti", "numeri", "telefono", "idraulico", "elettricista", "rubrica"],
    make: () => ({ title: "Contatti utili", icon: "📇", blocks: [table([col("Nome"), col("Ruolo"), col("Telefono"), col("Email"), col("Note")])] }),
  },
  {
    key: "Collezione",
    words: ["collezione", "monete", "francobolli", "vini", "vino", "cantina", "dischi", "vinili"],
    make: () => ({ title: "Collezione", icon: "🗃️", blocks: [table([col("Nome"), col("Anno", "numero"), col("Valore", "euro"), col("Stato", "scelta", ["Ottimo", "Buono", "Discreto"]), col("Note")])] }),
  },
  {
    key: "Ricette",
    words: ["ricett", "cucina", "piatti", "menu"],
    make: () => ({ title: "Ricette", icon: "🍝", blocks: [table([col("Piatto"), col("Tipo", "scelta", ["Primo", "Secondo", "Contorno", "Dolce"]), col("Tempo (min)", "numero"), col("Provata", "si-no"), col("Link")])] }),
  },
  {
    key: "Spese condivise",
    words: ["spese", "condivis", "condominio", "dividere", "quote"],
    make: () => ({ title: "Spese condivise", icon: "🧾", blocks: [table([col("Data", "data"), col("Descrizione"), col("Importo", "euro"), col("Pagato da"), col("Saldato", "si-no")])] }),
  },
  {
    key: "Progetto",
    words: ["progetto", "lavori", "ristruttur", "piano", "obiettiv"],
    make: () => ({ title: "Progetto", icon: "🛠️", blocks: [text("Obiettivo:"), { id: rid(), kind: "titolo", text: "Cose da fare" }, list([]), { id: rid(), kind: "titolo", text: "Spese" }, table([col("Voce"), col("Fornitore"), col("Costo", "euro"), col("Pagato", "si-no")])] }),
  },
];

/** Modello più adatto a una richiesta scritta (quando l'IA non c'è). */
export function guessTemplate(request: string) {
  const r = request.toLowerCase();
  let best = null as (typeof TEMPLATES)[number] | null;
  let score = 0;
  for (const t of TEMPLATES) {
    const s = t.words.filter((w) => r.includes(w)).length;
    if (s > score) [best, score] = [t, s];
  }
  return best;
}

const TYPES = new Set(COLUMN_TYPES.map(([t]) => t));
const str = (x: unknown, max = 300) => (typeof x === "string" ? x.slice(0, max) : "");

/** Controlla e ripulisce una pagina proposta dall'IA (forma, lunghezze, tipi ammessi). */
export function sanitizePage(raw: unknown): Pick<CustomPage, "title" | "icon" | "blocks"> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { title?: unknown; icon?: unknown; blocks?: unknown };
  const blocks: PageBlock[] = [];
  for (const b of Array.isArray(r.blocks) ? r.blocks.slice(0, 20) : []) {
    const x = b as Record<string, unknown>;
    const kind = x.kind;
    if (kind === "titolo" || kind === "testo") blocks.push({ id: rid(), kind, text: str(x.text, 2000) });
    else if (kind === "lista") blocks.push({ id: rid(), kind, items: (Array.isArray(x.items) ? x.items : []).slice(0, 50).map((i) => ({ id: rid(), text: str(typeof i === "string" ? i : (i as { text?: unknown })?.text, 300), done: false })) });
    else if (kind === "link") blocks.push({ id: rid(), kind, url: /^https?:\/\//.test(str(x.url)) ? str(x.url, 500) : "", label: str(x.label, 120) });
    else if (kind === "tabella") {
      const columns = (Array.isArray(x.columns) ? x.columns : []).slice(0, 12).map((c) => {
        const cc = c as { name?: unknown; type?: unknown; options?: unknown };
        const type = (TYPES.has(cc.type as ColumnType) ? cc.type : "testo") as ColumnType;
        return col(str(cc.name, 60) || "Colonna", type, Array.isArray(cc.options) ? cc.options.slice(0, 12).map((o) => str(o, 40)).filter(Boolean) : undefined);
      });
      if (columns.length) {
        const rows = (Array.isArray(x.rows) ? x.rows : []).slice(0, 50).map((row) => {
          const vals = Array.isArray(row) ? row : [];
          return { id: rid(), cells: Object.fromEntries(columns.map((c, i) => [c.id, normCell(c.type, vals[i])])) };
        });
        blocks.push({ id: rid(), kind, columns, rows });
      }
    }
  }
  if (!blocks.length) return null;
  const icon = str(r.icon, 8);
  return { title: str(r.title, 80) || "Nuova pagina", icon: icon && !/[a-z0-9]/i.test(icon) ? icon : "📄", blocks };
}

function normCell(type: ColumnType, v: unknown): string | number | boolean | null {
  if (v == null || v === "") return null;
  if (type === "numero" || type === "euro") {
    const n = typeof v === "number" ? v : Number(String(v).replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  if (type === "si-no") return v === true || /^(s[iì]|true|x|1)$/i.test(String(v));
  if (type === "data") return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null;
  return String(v).slice(0, 500);
}
