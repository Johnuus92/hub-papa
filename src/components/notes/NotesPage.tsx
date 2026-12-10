"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Bold, CalendarDays, CheckSquare, Folder, Heading, List, Pin, Plus, Search, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { tagStyle } from "@/lib/work";
import type { NoteDoc } from "@/lib/types";
import Markdown from "./Markdown";

const ICONS = ["📝", "💡", "📌", "💶", "🏠", "📈", "🧾", "✈️", "🩺", "🚗", "🎁", "📚", "🍝", "⭐"];

/** Note con cartelle, etichette, collegamento a un giorno o a un titolo del portafoglio. */
export default function NotesPage() {
  const { state, update } = useHub();
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const notes = state.work.notes;
  const current = notes.find((n) => n.id === id) ?? null;

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return notes
      .filter((n) => (folder === null || n.folder === folder) && (!tag || n.tags.includes(tag)) && (!t || n.title.toLowerCase().includes(t) || n.body.toLowerCase().includes(t)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [notes, q, folder, tag]);
  const tags = [...new Set(notes.flatMap((n) => n.tags))].sort();

  function create() {
    const n: NoteDoc = {
      id: newId(), title: "Nuova nota", icon: "📝", folder: folder ?? "", tags: tag ? [tag] : [], body: "", date: null, assetId: null,
      pinned: false, createdAt: Date.now(), updatedAt: Date.now(),
    };
    update((s) => ({ ...s, work: { ...s.work, notes: [n, ...s.work.notes] } }));
    router.push(`/note?id=${n.id}`);
  }
  function addFolder() {
    const name = prompt("Nome della nuova cartella")?.trim();
    if (name && !state.work.folders.includes(name)) update((s) => ({ ...s, work: { ...s.work, folders: [...s.work.folders, name] } }));
  }

  return (
    <div className="page">
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h1 className="page-title">Note</h1>
            <button className="btn btn-primary py-1.5" onClick={create}><Plus size={16} /> Nuova</button>
          </div>
          <label className="flex items-center gap-2 rounded-full bg-surface px-3 py-2">
            <Search size={16} className="text-muted" />
            <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted" placeholder="Cerca nelle note" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div>
            <div className="mb-1 flex items-center justify-between text-[0.85em] font-medium text-muted">
              Cartelle <button onClick={addFolder} aria-label="Nuova cartella"><Plus size={15} /></button>
            </div>
            <ul className="flex flex-col">
              {[[null, "Tutte le note"] as const, ...state.work.folders.map((f) => [f, f] as const), ["", "Senza cartella"] as const].map(([v, l]) => (
                <li key={String(v)}>
                  <button className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left ${folder === v ? "bg-hover font-semibold" : "hover:bg-hover"}`} onClick={() => setFolder(v)}>
                    <Folder size={15} className="text-muted" /> <span className="flex-1">{l}</span>
                    <span className="text-[0.8em] text-muted">{v === null ? notes.length : notes.filter((n) => n.folder === v).length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {tags.map((t) => (
                <button key={t} className={`tag ${tag === t ? "ring-2 ring-foreground/40" : ""}`} style={tagStyle(t)} onClick={() => setTag(tag === t ? null : t)}>{t}</button>
              ))}
            </div>
          )}
          <ul className="flex flex-col gap-1">
            {list.map((n) => (
              <li key={n.id}>
                <Link href={`/note?id=${n.id}`} className={`flex items-start gap-2 rounded-xl px-3 py-2 ${n.id === id ? "bg-surface" : "hover:bg-hover"}`}>
                  <span aria-hidden>{n.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 truncate font-medium">{n.pinned && <Pin size={12} className="text-accent" />}{n.title}</span>
                    <span className="line-clamp-1 text-[0.82em] text-muted">{n.body.replace(/\[[ xX]\]/g, "").replace(/[#*>\-[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "Vuota"}</span>
                  </span>
                </Link>
              </li>
            ))}
            {list.length === 0 && <li className="px-2 text-muted">Nessuna nota.</li>}
          </ul>
        </aside>

        {current ? <Editor key={current.id} note={current} /> : (
          <div className="flex min-h-96 flex-col items-center justify-center gap-3 rounded-2xl bg-surface text-muted">
            <p>Scegli una nota oppure creane una nuova.</p>
            <button className="btn btn-primary" onClick={create}><Plus size={16} /> Nuova nota</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Editor({ note }: { note: NoteDoc }) {
  const { state, update } = useHub();
  const router = useRouter();
  const [mode, setMode] = useState<"leggi" | "scrivi">(note.body ? "leggi" : "scrivi");
  const [tagText, setTagText] = useState("");
  const [iconOpen, setIconOpen] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  const patch = (p: Partial<NoteDoc>) =>
    update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, ...p, updatedAt: Date.now() } : n)) } }));
  const remove = () => {
    if (!confirm(`Eliminare la nota «${note.title}»?`)) return;
    update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.filter((n) => n.id !== note.id) } }));
    router.push("/note");
  };
  const toggleLine = (i: number) => {
    const lines = note.body.split("\n");
    lines[i] = lines[i].replace(/\[( |x|X)\]/, (m) => (m === "[ ]" ? "[x]" : "[ ]"));
    patch({ body: lines.join("\n") });
  };
  const insert = (prefix: string, wrap = false) => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    let next: string;
    if (wrap) next = value.slice(0, a) + prefix + value.slice(a, b) + prefix + value.slice(b);
    else {
      const ls = value.lastIndexOf("\n", a - 1) + 1;
      next = value.slice(0, ls) + prefix + value.slice(ls);
    }
    patch({ body: next });
    setTimeout(() => el.focus(), 0);
  };
  const asset = state.portfolios.assets.find((a) => a.id === note.assetId);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });

  return (
    <article className="flex min-h-[70vh] flex-col gap-4 rounded-2xl bg-background p-1">
      <div className="flex items-start gap-3">
        <div className="relative">
          <button className="text-[2.2em] leading-none" onClick={() => setIconOpen(!iconOpen)} aria-label="Cambia icona">{note.icon}</button>
          {iconOpen && (
            <div className="absolute left-0 top-12 z-10 grid w-56 grid-cols-7 gap-1 rounded-xl bg-surface p-2 shadow-xl">
              {ICONS.map((i) => <button key={i} className="rounded p-1 text-[1.3em] hover:bg-hover" onClick={() => { patch({ icon: i }); setIconOpen(false); }}>{i}</button>)}
            </div>
          )}
        </div>
        <input className="min-w-0 flex-1 bg-transparent text-[2.1em] font-bold leading-tight tracking-tight outline-none" value={note.title} onChange={(e) => patch({ title: e.target.value })} aria-label="Titolo" />
        <button className={`btn-icon ${note.pinned ? "text-accent" : ""}`} onClick={() => patch({ pinned: !note.pinned })} aria-label={note.pinned ? "Togli dai fissati" : "Fissa in alto"} title="Fissa"><Pin size={15} /></button>
        <button className="btn-icon" onClick={remove} aria-label="Elimina nota" title="Elimina"><Trash2 size={15} /></button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[0.85em]">
        <span className="chip py-0.5">Creata {fmt(note.createdAt)}</span>
        <span className="chip py-0.5">Modificata {fmt(note.updatedAt)}</span>
        <select className="chip py-0.5" value={note.folder} onChange={(e) => patch({ folder: e.target.value })} aria-label="Cartella">
          <option value="">Nessuna cartella</option>
          {state.work.folders.map((f) => <option key={f} value={f}>📁 {f}</option>)}
        </select>
        <label className="chip flex items-center gap-1 py-0.5">
          <CalendarDays size={13} />
          <input type="date" className="bg-transparent outline-none" value={note.date ?? ""} onChange={(e) => patch({ date: e.target.value || null })} aria-label="Collega a un giorno" title="Collega a un giorno del calendario" />
        </label>
        <select className="chip py-0.5" value={note.assetId ?? ""} onChange={(e) => patch({ assetId: e.target.value || null })} aria-label="Collega a un titolo">
          <option value="">Nessun titolo collegato</option>
          {state.portfolios.assets.map((a) => <option key={a.id} value={a.id}>📈 {a.name}</option>)}
        </select>
        {asset && <Link href="/portafogli" className="text-primary underline">vai al portafoglio</Link>}
        {note.tags.map((t) => (
          <button key={t} className="tag" style={tagStyle(t)} onClick={() => patch({ tags: note.tags.filter((x) => x !== t) })} title="Togli">{t} ✕</button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); const v = tagText.trim(); if (v && !note.tags.includes(v)) patch({ tags: [...note.tags, v] }); setTagText(""); }}>
          <input className="w-28 rounded-full border border-dashed border-line bg-transparent px-2 py-0.5 outline-none" placeholder="+ etichetta" value={tagText} onChange={(e) => setTagText(e.target.value)} aria-label="Nuova etichetta" />
        </form>
      </div>

      <div className="flex items-center gap-2 border-b border-line pb-2">
        <div className="flex gap-1 rounded-full bg-hover p-1">
          <button className={`rounded-full px-3 py-0.5 ${mode === "leggi" ? "bg-background font-semibold shadow-sm" : ""}`} onClick={() => setMode("leggi")}>Leggi</button>
          <button className={`rounded-full px-3 py-0.5 ${mode === "scrivi" ? "bg-background font-semibold shadow-sm" : ""}`} onClick={() => setMode("scrivi")}>Scrivi</button>
        </div>
        {mode === "scrivi" && (
          <div className="flex gap-1 text-muted">
            <button className="btn-icon" onClick={() => insert("## ")} title="Titolo" aria-label="Titolo"><Heading size={15} /></button>
            <button className="btn-icon" onClick={() => insert("- ")} title="Elenco" aria-label="Elenco"><List size={15} /></button>
            <button className="btn-icon" onClick={() => insert("- [ ] ")} title="Casella da spuntare" aria-label="Casella"><CheckSquare size={15} /></button>
            <button className="btn-icon" onClick={() => insert("**", true)} title="Grassetto" aria-label="Grassetto"><Bold size={15} /></button>
          </div>
        )}
      </div>

      {mode === "scrivi" ? (
        <textarea
          ref={area}
          className="min-h-[50vh] flex-1 resize-none bg-transparent leading-relaxed outline-none placeholder:text-muted"
          value={note.body}
          onChange={(e) => patch({ body: e.target.value })}
          placeholder={"Scrivi qui…\n\n## Titolo\n- elenco\n- [ ] cosa da fare\n**grassetto**"}
          aria-label="Testo della nota"
          autoFocus
        />
      ) : (
        <div className="min-h-[50vh] cursor-text" onDoubleClick={() => setMode("scrivi")}>
          {note.body ? <Markdown text={note.body} onToggle={toggleLine} /> : <p className="text-muted">Nota vuota: premi «Scrivi».</p>}
        </div>
      )}
    </article>
  );
}
