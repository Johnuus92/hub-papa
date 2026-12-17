"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { CalendarDays, CheckSquare, ChevronDown, Folder, Heading, List, ListOrdered, Pin, Plus, Quote, Search, Trash2, Users } from "lucide-react";
import { deleteNote } from "@/lib/notes/shared";
import { NotePresence, NoteSharePanel } from "./NoteShare";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { tagStyle } from "@/lib/work";
import type { NoteDoc } from "@/lib/types";
import BlockEditor, { type BlockType } from "./BlockEditor";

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
                    <span className="flex items-center gap-1 truncate font-medium">{n.pinned && <Pin size={12} className="text-accent" />}{n.title}{n.shared && <Users size={12} className="shrink-0 text-muted" aria-label="Condivisa" />}</span>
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
  const { state, update, session } = useHub();
  const [sharing, setSharing] = useState(false);
  const router = useRouter();
  const [tagText, setTagText] = useState("");
  const [iconOpen, setIconOpen] = useState(false);
  const [props, setProps] = useState(false);
  const setLine = useRef<((t: BlockType) => void) | null>(null);

  const patch = (p: Partial<NoteDoc>) =>
    update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, ...p, updatedAt: Date.now() } : n)) } }));
  const owner = !note.shared || note.sharedOwner === session?.user.id;
  const remove = () => {
    const ask = !note.shared ? `Eliminare la nota «${note.title}»?` : owner ? `Eliminare la nota «${note.title}» per tutti quelli con cui è condivisa?` : `Uscire dalla nota «${note.title}»? Non la vedrai più.`;
    if (!confirm(ask)) return;
    void deleteNote(note, session?.user.id, update).then(() => router.push("/note"), (e: Error) => alert(`Non riuscito: ${e.message}`));
  };
  const asset = state.portfolios.assets.find((a) => a.id === note.assetId);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
  const tool = (t: BlockType, label: string, icon: React.ReactNode) => (
    <button
      className="btn-icon"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setLine.current?.(t)}
      title={label}
      aria-label={label}
    >
      {icon}
    </button>
  );
  const row = "grid grid-cols-[8.5rem_1fr] items-center gap-2 py-1";

  return (
    <article className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col gap-3 rounded-2xl bg-background px-2 py-1">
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
        <button className={`btn-icon ${note.shared ? "bg-primary/15 text-primary" : ""}`} onClick={() => setSharing(!sharing)} aria-label="Condividi" aria-expanded={sharing} title={note.shared ? "Condivisa" : "Condividi"} data-tour="nota-condividi"><Users size={15} /></button>
        <button className={`btn-icon ${note.pinned ? "text-accent" : ""}`} onClick={() => patch({ pinned: !note.pinned })} aria-label={note.pinned ? "Togli dai fissati" : "Fissa in alto"} title="Fissa"><Pin size={15} /></button>
        <button className="btn-icon" onClick={remove} aria-label="Elimina nota" title="Elimina"><Trash2 size={15} /></button>
      </div>

      {sharing && (
        <div className="rounded-xl border border-line p-3">
          <NoteSharePanel note={note} onLeft={() => router.push("/note")} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.85em] text-muted">
        <span>Modificata {fmt(note.updatedAt)}{note.sharedBy && ` da ${note.sharedBy}`}</span>
        {note.shared && <span className="flex items-center gap-1"><Users size={13} /> Condivisa</span>}
        {note.shared && <NotePresence rowId={note.shared} />}
        {note.folder && <span className="flex items-center gap-1"><Folder size={13} /> {note.folder}</span>}
        {note.date && <span className="flex items-center gap-1"><CalendarDays size={13} /> {new Date(note.date + "T12:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>}
        {asset && <Link href="/portafogli" className="text-primary hover:underline">📈 {asset.name}</Link>}
        {note.tags.map((t) => <span key={t} className="tag" style={tagStyle(t)}>{t}</span>)}
        <button className="flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-hover" onClick={() => setProps(!props)} aria-expanded={props}>
          <ChevronDown size={13} className={props ? "rotate-180 transition" : "transition"} /> {props ? "Nascondi dettagli" : "Dettagli"}
        </button>
      </div>

      {props && (
        <div className="rounded-xl border border-line px-3 py-1 text-[0.9em]">
          <div className={row}>
            <span className="text-muted">Cartella</span>
            <select className="w-fit rounded-md bg-transparent px-1 py-0.5 hover:bg-hover" value={note.folder} onChange={(e) => patch({ folder: e.target.value })} aria-label="Cartella">
              <option value="">Nessuna</option>
              {state.work.folders.map((f) => <option key={f} value={f}>📁 {f}</option>)}
            </select>
          </div>
          <div className={row}>
            <span className="text-muted">Giorno collegato</span>
            <input type="date" className="w-fit rounded-md bg-transparent px-1 py-0.5 outline-none hover:bg-hover" value={note.date ?? ""} onChange={(e) => patch({ date: e.target.value || null })} aria-label="Collega a un giorno" />
          </div>
          <div className={row}>
            <span className="text-muted">Titolo in portafoglio</span>
            <select className="w-fit rounded-md bg-transparent px-1 py-0.5 hover:bg-hover" value={note.assetId ?? ""} onChange={(e) => patch({ assetId: e.target.value || null })} aria-label="Collega a un titolo">
              <option value="">Nessuno</option>
              {state.portfolios.assets.map((a) => <option key={a.id} value={a.id}>📈 {a.name}</option>)}
            </select>
          </div>
          <div className={row}>
            <span className="text-muted">Etichette</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {note.tags.map((t) => (
                <button key={t} className="tag" style={tagStyle(t)} onClick={() => patch({ tags: note.tags.filter((x) => x !== t) })} title="Togli">{t} ✕</button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); const v = tagText.trim(); if (v && !note.tags.includes(v)) patch({ tags: [...note.tags, v] }); setTagText(""); }}>
                <input className="w-28 rounded-full border border-dashed border-line bg-transparent px-2 py-0.5 outline-none" placeholder="+ etichetta" value={tagText} onChange={(e) => setTagText(e.target.value)} aria-label="Nuova etichetta" />
              </form>
            </div>
          </div>
          <div className={`${row} text-muted`}>
            <span>Creata</span>
            <span>{fmt(note.createdAt)}</span>
          </div>
        </div>
      )}

      <div className="sticky top-0 z-[1] flex items-center gap-1 border-b border-line bg-background pb-2 text-muted">
        {tool("h2", "Titolo", <Heading size={15} />)}
        {tool("ul", "Elenco puntato", <List size={15} />)}
        {tool("ol", "Elenco numerato", <ListOrdered size={15} />)}
        {tool("todo", "Casella da spuntare", <CheckSquare size={15} />)}
        {tool("quote", "Citazione", <Quote size={15} />)}
        <span className="ml-auto hidden text-[0.8em] sm:inline">Invio continua l&apos;elenco · Tab rientra · Invio su riga vuota esce</span>
      </div>

      <div className="min-h-[50vh] flex-1 cursor-text pb-10" data-note-editor>
        <BlockEditor key={note.id} value={note.body} onChange={(body) => patch({ body })} focusRef={setLine} />
      </div>
    </article>
  );
}
