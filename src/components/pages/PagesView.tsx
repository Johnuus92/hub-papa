"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ExternalLink, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { apiFetch } from "@/lib/apiFetch";
import { block, col, COLUMN_TYPES, guessTemplate, newPage, TEMPLATES } from "@/lib/pages";
import type { ColumnType, CustomPage, PageBlock, PageColumn } from "@/lib/types";

type Cell = string | number | boolean | null;
const rid = () => Math.random().toString(36).slice(2, 10);
const euro = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** Pagine personali in stile Notion: elenco, modelli, creazione con IA e editor a blocchi. */
export default function PagesView() {
  const params = useSearchParams();
  const id = params.get("id");
  const { state } = useHub();
  const page = id ? state.pages.list.find((p) => p.id === id) : undefined;
  if (id && page) return <PageEditor key={page.id} page={page} />;
  return <PagesHome missing={!!id} />;
}

function usePages() {
  const { update } = useHub();
  const save = (p: CustomPage) => update((s) => ({ ...s, pages: { list: s.pages.list.some((x) => x.id === p.id) ? s.pages.list.map((x) => (x.id === p.id ? { ...p, updatedAt: Date.now() } : x)) : [...s.pages.list, p] } }));
  const remove = (pid: string) => update((s) => ({ ...s, pages: { list: s.pages.list.filter((x) => x.id !== pid) } }));
  return { save, remove };
}

function PagesHome({ missing }: { missing: boolean }) {
  const { state } = useHub();
  const { save } = usePages();
  const router = useRouter();
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ai, setAi] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/ai/giornata")
      .then((r) => r.json())
      .then((d: { available?: boolean }) => setAi(!!d.available))
      .catch(() => setAi(false));
  }, []);

  const open = (p: CustomPage) => {
    save(p);
    router.push(`/pagine?id=${p.id}`);
  };

  const create = async () => {
    const q = ask.trim();
    if (!q) return;
    setBusy(true);
    setMsg("");
    try {
      if (ai) {
        const r = await apiFetch("/api/ai/pagina", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: q }) });
        const d = (await r.json()) as { page?: Pick<CustomPage, "title" | "icon" | "blocks">; error?: string };
        if (d.page) return open(newPage(d.page));
        if (d.error) setMsg(d.error + " Uso un modello simile.");
      }
      const t = guessTemplate(q);
      if (t) return open(newPage(t.make()));
      open(newPage({ title: q.charAt(0).toUpperCase() + q.slice(1, 60), blocks: [block("testo"), { ...block("tabella") }] }));
    } finally {
      setBusy(false);
    }
  };

  const list = [...state.pages.list].sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div className="page flex flex-col gap-5">
      <header>
        <h1 className="page-title">Le mie pagine</h1>
        <p className="text-muted">Crea le sezioni che ti servono: un diario, una raccolta, una tabella di spese. Compaiono nel menu a sinistra.</p>
      </header>
      {missing && <p className="card text-[0.95em]">Questa pagina non esiste più.</p>}

      <section className="card flex flex-col gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Sparkles size={18} /> Descrivi cosa ti serve</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input flex-1"
            placeholder="Es. tenere traccia della pressione ogni mattina, la collezione di vini, le spese della casa al mare…"
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
          />
          <button className="btn btn-primary" onClick={create} disabled={busy || !ask.trim()}>{busy ? "Creo…" : "Crea pagina"}</button>
        </div>
        <p className="text-[0.82em] text-muted">
          {ai ? "L'IA gratuita prepara la pagina con le colonne giuste; poi la modifichi come vuoi." : "Senza IA collegata scelgo il modello più vicino alla richiesta. Per l'IA gratuita vedi la guida ia-gratuita."}
        </p>
        {msg && <p className="text-[0.9em]">{msg}</p>}
      </section>

      {list.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Pagine</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {list.map((p) => (
              <Link key={p.id} href={`/pagine?id=${p.id}`} className="card flex items-center gap-3 hover:border-accent">
                <span className="text-2xl">{p.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.title || "Senza titolo"}</span>
                  <span className="text-[0.8em] text-muted">{p.blocks.length} blocchi{p.inMenu ? " · nel menu" : ""}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Parti da un modello</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <button className="card text-left hover:border-accent" onClick={() => open(newPage({ title: "", blocks: [block("testo")] }))}>
            <span className="text-2xl">📄</span>
            <span className="mt-1 block font-semibold">Pagina vuota</span>
          </button>
          {TEMPLATES.map((t) => {
            const m = t.make();
            return (
              <button key={t.key} className="card text-left hover:border-accent" onClick={() => open(newPage(m))}>
                <span className="text-2xl">{m.icon}</span>
                <span className="mt-1 block font-semibold">{t.key}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function PageEditor({ page }: { page: CustomPage }) {
  const { save, remove } = usePages();
  const router = useRouter();
  const set = (p: Partial<CustomPage>) => save({ ...page, ...p });
  const setBlock = (b: PageBlock) => set({ blocks: page.blocks.map((x) => (x.id === b.id ? b : x)) });
  const move = (i: number, d: number) => {
    const bl = [...page.blocks];
    const j = i + d;
    if (j < 0 || j >= bl.length) return;
    [bl[i], bl[j]] = [bl[j], bl[i]];
    set({ blocks: bl });
  };
  const del = () => {
    if (!confirm(`Eliminare la pagina «${page.title || "Senza titolo"}» e tutto il suo contenuto?`)) return;
    remove(page.id);
    router.push("/pagine");
  };

  return (
    <div className="page flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/pagine" className="btn py-1"><ChevronLeft size={16} /> Le mie pagine</Link>
        <span className="flex-1" />
        <label className="flex items-center gap-2 text-[0.9em]">
          <input type="checkbox" checked={page.inMenu} onChange={(e) => set({ inMenu: e.target.checked })} /> Mostra nel menu
        </label>
        <button className="btn py-1" onClick={del}><Trash2 size={16} /> Elimina pagina</button>
      </div>

      <div className="flex items-center gap-3">
        <input className="input w-16 text-center text-2xl" value={page.icon} maxLength={4} onChange={(e) => set({ icon: e.target.value })} aria-label="Icona" />
        <input className="page-title min-w-0 flex-1 bg-transparent outline-none" placeholder="Titolo della pagina" value={page.title} onChange={(e) => set({ title: e.target.value })} aria-label="Titolo" autoFocus={!page.title} />
      </div>

      <div className="flex flex-col gap-3">
        {page.blocks.map((b, i) => (
          <div key={b.id} className="group relative">
            <div className="absolute -top-3 right-2 z-10 hidden gap-1 rounded-lg border border-line bg-[var(--background)] p-0.5 group-focus-within:flex group-hover:flex">
              <button className="btn-icon h-7 w-7" onClick={() => move(i, -1)} aria-label="Sposta su"><ArrowUp size={14} /></button>
              <button className="btn-icon h-7 w-7" onClick={() => move(i, 1)} aria-label="Sposta giù"><ArrowDown size={14} /></button>
              <button className="btn-icon h-7 w-7" onClick={() => set({ blocks: page.blocks.filter((x) => x.id !== b.id) })} aria-label="Elimina blocco"><Trash2 size={14} /></button>
            </div>
            <BlockView b={b} onChange={setBlock} />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <span className="self-center text-[0.9em] text-muted">Aggiungi:</span>
        {([["titolo", "Titolo"], ["testo", "Testo"], ["lista", "Lista di controllo"], ["tabella", "Tabella"], ["link", "Link"]] as [PageBlock["kind"], string][]).map(([k, l]) => (
          <button key={k} className="chip inline-flex items-center gap-1" onClick={() => set({ blocks: [...page.blocks, block(k)] })}><Plus size={14} /> {l}</button>
        ))}
      </div>
    </div>
  );
}

function BlockView({ b, onChange }: { b: PageBlock; onChange: (b: PageBlock) => void }) {
  switch (b.kind) {
    case "titolo":
      return <input className="w-full bg-transparent text-[1.3em] font-semibold outline-none" placeholder="Titolo di sezione" value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} />;
    case "testo":
      return <AutoText value={b.text} onChange={(text) => onChange({ ...b, text })} />;
    case "link":
      return (
        <div className="card flex flex-wrap items-center gap-2">
          <input className="input flex-1" placeholder="Nome del link" value={b.label} onChange={(e) => onChange({ ...b, label: e.target.value })} />
          <input className="input flex-[2]" placeholder="https://…" value={b.url} onChange={(e) => onChange({ ...b, url: e.target.value })} />
          {/^https?:\/\//.test(b.url) && <a className="btn py-1" href={b.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Apri</a>}
        </div>
      );
    case "lista":
      return <ChecklistBlock b={b} onChange={onChange} />;
    case "tabella":
      return <TableBlock b={b} onChange={onChange} />;
  }
}

function AutoText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <textarea
      className="w-full resize-none bg-transparent leading-relaxed outline-none [field-sizing:content]"
      rows={Math.max(1, value.split("\n").length)}
      placeholder="Scrivi qui…"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function ChecklistBlock({ b, onChange }: { b: Extract<PageBlock, { kind: "lista" }>; onChange: (b: PageBlock) => void }) {
  const [t, setT] = useState("");
  const add = () => {
    if (!t.trim()) return;
    onChange({ ...b, items: [...b.items, { id: rid(), text: t.trim(), done: false }] });
    setT("");
  };
  return (
    <div className="flex flex-col gap-1">
      {b.items.map((it) => (
        <div key={it.id} className="flex items-center gap-2">
          <input type="checkbox" checked={it.done} onChange={(e) => onChange({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, done: e.target.checked } : x)) })} />
          <input className={`flex-1 bg-transparent outline-none ${it.done ? "text-muted line-through" : ""}`} value={it.text} onChange={(e) => onChange({ ...b, items: b.items.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)) })} />
          <button className="btn-icon h-7 w-7" onClick={() => onChange({ ...b, items: b.items.filter((x) => x.id !== it.id) })} aria-label="Togli"><X size={14} /></button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Plus size={16} className="text-muted" />
        <input className="flex-1 bg-transparent outline-none" placeholder="Nuova voce, Invio per aggiungere" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} onBlur={add} />
      </div>
    </div>
  );
}

function TableBlock({ b, onChange }: { b: Extract<PageBlock, { kind: "tabella" }>; onChange: (b: PageBlock) => void }) {
  const [edit, setEdit] = useState<string | null>(null);
  const setCol = (c: PageColumn) => onChange({ ...b, columns: b.columns.map((x) => (x.id === c.id ? c : x)) });
  const setCell = (rowId: string, colId: string, v: Cell) => onChange({ ...b, rows: b.rows.map((r) => (r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: v } } : r)) });
  const total = (c: PageColumn) => b.rows.reduce((s, r) => s + (typeof r.cells[c.id] === "number" ? (r.cells[c.id] as number) : 0), 0);
  const hasTotals = b.columns.some((c) => c.type === "numero" || c.type === "euro");

  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full border-collapse text-[0.92em]">
        <thead>
          <tr>
            {b.columns.map((c) => (
              <th key={c.id} className="border-b border-line px-2 py-1.5 text-left font-semibold">
                <button className="w-full text-left hover:underline" onClick={() => setEdit(edit === c.id ? null : c.id)} title="Modifica colonna">{c.name}</button>
                {edit === c.id && (
                  <div className="mt-1 flex flex-col gap-1 font-normal">
                    <input className="input py-1" value={c.name} onChange={(e) => setCol({ ...c, name: e.target.value })} aria-label="Nome colonna" />
                    <select className="input py-1" value={c.type} onChange={(e) => setCol({ ...col(c.name, e.target.value as ColumnType, c.options), id: c.id })} aria-label="Tipo colonna">
                      {COLUMN_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
                    </select>
                    {c.type === "scelta" && (
                      <input className="input py-1" value={(c.options ?? []).join(", ")} placeholder="Opzioni separate da virgola" onChange={(e) => setCol({ ...c, options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
                    )}
                    <button className="btn py-0.5 text-[0.85em]" onClick={() => onChange({ ...b, columns: b.columns.filter((x) => x.id !== c.id) })}><Trash2 size={13} /> Togli colonna</button>
                  </div>
                )}
              </th>
            ))}
            <th className="w-10 border-b border-line">
              <button className="btn-icon h-7 w-7" onClick={() => onChange({ ...b, columns: [...b.columns, col("Colonna")] })} aria-label="Aggiungi colonna"><Plus size={14} /></button>
            </th>
          </tr>
        </thead>
        <tbody>
          {b.rows.map((r) => (
            <tr key={r.id} className="border-b border-line/60">
              {b.columns.map((c) => (
                <td key={c.id} className="px-1 py-0.5"><CellInput c={c} v={r.cells[c.id] ?? null} onChange={(v) => setCell(r.id, c.id, v)} /></td>
              ))}
              <td><button className="btn-icon h-7 w-7" onClick={() => onChange({ ...b, rows: b.rows.filter((x) => x.id !== r.id) })} aria-label="Togli riga"><X size={14} /></button></td>
            </tr>
          ))}
          {hasTotals && b.rows.length > 1 && (
            <tr className="font-semibold">
              {b.columns.map((c) => (
                <td key={c.id} className="px-2 py-1.5 text-right">{c.type === "euro" ? euro(total(c)) : c.type === "numero" && total(c) ? `Σ ${total(c).toLocaleString("it-IT")}` : ""}</td>
              ))}
              <td />
            </tr>
          )}
        </tbody>
      </table>
      <button className="m-2 btn py-1" onClick={() => onChange({ ...b, rows: [...b.rows, { id: rid(), cells: {} }] })}><Plus size={15} /> Riga</button>
    </div>
  );
}

function CellInput({ c, v, onChange }: { c: PageColumn; v: Cell; onChange: (v: Cell) => void }) {
  const cls = "w-full min-w-24 rounded bg-transparent px-1 py-1 outline-none focus:bg-[var(--surface-2,rgba(0,0,0,0.04))]";
  switch (c.type) {
    case "si-no":
      return <input type="checkbox" className="mx-2" checked={v === true} onChange={(e) => onChange(e.target.checked)} aria-label={c.name} />;
    case "data":
      return <input type="date" className={cls} value={typeof v === "string" ? v : ""} onChange={(e) => onChange(e.target.value || null)} aria-label={c.name} />;
    case "numero":
    case "euro":
      return <input type="number" step="any" className={`${cls} text-right`} value={typeof v === "number" ? v : ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} aria-label={c.name} />;
    case "scelta":
      return (
        <select className={cls} value={typeof v === "string" ? v : ""} onChange={(e) => onChange(e.target.value || null)} aria-label={c.name}>
          <option value="">—</option>
          {(c.options ?? []).map((o) => <option key={o}>{o}</option>)}
        </select>
      );
    default:
      return <input className={cls} value={typeof v === "string" ? v : v == null ? "" : String(v)} onChange={(e) => onChange(e.target.value)} aria-label={c.name} />;
  }
}
