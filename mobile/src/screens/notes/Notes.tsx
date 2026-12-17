"use client";

import { useMemo, useState } from "react";
import { Folder, FolderPlus, NotebookPen, Pin, PinOff, SquarePen, Trash2, Users } from "lucide-react";
import { deleteNote } from "@/lib/notes/shared";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { tagStyle } from "@/lib/work";
import type { NoteDoc } from "@/lib/types";
import Screen from "@m/ui/Screen";
import { BarButton, Empty, SearchField, Section } from "@m/ui/kit";
import { actionSheet, confirm, prompt, SwipeRow, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";

export const preview = (n: NoteDoc) => n.body.replace(/\[[ xX]\]/g, "").replace(/[#*>\-[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 90) || "Nessun testo aggiuntivo";
const when = (ms: number) => {
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  if (now.getTime() - ms < 6 * 864e5) return d.toLocaleDateString("it-IT", { weekday: "long" });
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "numeric", year: "2-digit" });
};

/** Note come l'app Note: cartelle in alto, note fissate e recenti, nuova nota dalla barra in basso. */
export default function Notes() {
  const { state, update, session } = useHub();
  const nav = useNav();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const notes = state.work.notes;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return notes
      .filter((n) => (folder === null || n.folder === folder) && (!tag || n.tags.includes(tag)) && (!t || n.title.toLowerCase().includes(t) || n.body.toLowerCase().includes(t)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, q, folder, tag]);
  const tags = [...new Set(notes.flatMap((n) => n.tags))].sort();
  const pinned = list.filter((n) => n.pinned);
  const rest = list.filter((n) => !n.pinned);

  function create() {
    const n: NoteDoc = { id: newId(), title: "", icon: "📝", folder: folder ?? "", tags: tag ? [tag] : [], body: "", date: null, assetId: null, pinned: false, createdAt: Date.now(), updatedAt: Date.now() };
    update((s) => ({ ...s, work: { ...s.work, notes: [n, ...s.work.notes] } }));
    nav.push(`/note?id=${n.id}&nuova=1`);
  }
  async function addFolder() {
    const name = (await prompt({ title: "Nuova cartella", placeholder: "Nome", ok: "Crea" }))?.trim();
    if (name && !state.work.folders.includes(name)) update((s) => ({ ...s, work: { ...s.work, folders: [...s.work.folders, name] } }));
    if (name) setFolder(name);
  }
  function folderMenu(f: string) {
    actionSheet({ title: f, actions: [
      { label: "Rinomina", onPress: async () => {
        const n = (await prompt({ title: "Rinomina cartella", value: f, ok: "Salva" }))?.trim();
        if (!n || n === f) return;
        update((s) => ({ ...s, work: { ...s.work, folders: s.work.folders.map((x) => (x === f ? n : x)), notes: s.work.notes.map((x) => (x.folder === f ? { ...x, folder: n } : x)) } }));
        setFolder(n);
      } },
      { label: "Elimina cartella (le note restano)", destructive: true, onPress: async () => {
        if (!(await confirm({ title: `Eliminare la cartella “${f}”?`, message: "Le note dentro passano in “Senza cartella”.", ok: "Elimina", destructive: true }))) return;
        update((s) => ({ ...s, work: { ...s.work, folders: s.work.folders.filter((x) => x !== f), notes: s.work.notes.map((x) => (x.folder === f ? { ...x, folder: "" } : x)) } }));
        setFolder(null);
      } },
    ] });
  }
  const patch = (id: string, p: Partial<NoteDoc>) => update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === id ? { ...n, ...p } : n)) } }));
  const remove = async (n: NoteDoc) => {
    if (n.shared && !(await confirm({ title: n.sharedOwner === session?.user.id ? "Eliminare per tutti?" : "Uscire dalla nota?", message: n.sharedOwner === session?.user.id ? "È condivisa: sparisce anche agli altri." : "Non la vedrai più.", ok: "Sì", destructive: true }))) return;
    try {
      await deleteNote(n, session?.user.id, update);
      toast(n.shared && n.sharedOwner !== session?.user.id ? "Sei uscito dalla nota" : "Nota eliminata", Trash2);
    } catch (e) {
      toast(`Non riuscito: ${(e as Error).message}`);
    }
  };
  const cell = (n: NoteDoc) => (
    <SwipeRow key={n.id}
      left={[{ label: n.pinned ? "Sblocca" : "Fissa", color: "var(--ios-orange)", icon: n.pinned ? PinOff : Pin, onPress: () => patch(n.id, { pinned: !n.pinned }) }]}
      right={[{ label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => void remove(n) }]}>
      <button className="row row-tap flex-col !items-stretch !gap-0.5 text-left" onClick={() => nav.push(`/note?id=${n.id}`)}>
        <span className="flex items-center gap-1.5 truncate t-headline">{n.icon} {n.title || "Nuova nota"}{n.shared && <Users size={14} className="shrink-0 text-ios-label2" aria-label="Condivisa" />}</span>
        <span className="flex gap-2 t-sub text-ios-label2"><span className="shrink-0">{when(n.updatedAt)}</span><span className="truncate">{preview(n)}</span></span>
        {(n.folder && folder === null) || n.tags.length ? (
          <span className="flex flex-wrap items-center gap-1 t-cap text-ios-label2">
            {n.folder && folder === null && <span className="flex items-center gap-1"><Folder size={11} /> {n.folder}</span>}
            {n.tags.map((t) => <span key={t} className="tag !py-0 !text-[0.72rem]" style={tagStyle(t)}>{t}</span>)}
          </span>
        ) : null}
      </button>
    </SwipeRow>
  );

  return (
    <Screen title={folder === null ? "Note" : folder || "Senza cartella"} large
      right={<BarButton icon={FolderPlus} label="Nuova cartella" onPress={addFolder} />}
      header={<SearchField value={q} onChange={setQ} placeholder="Cerca nelle note" />}
      toolbar={<><span className="t-cap text-ios-label2">{list.length} {list.length === 1 ? "nota" : "note"}</span><button className="tap text-tint" aria-label="Nuova nota" onClick={create}><SquarePen size={24} /></button></>}
    >
      <div className="snap-x mb-3 gap-2 px-4">
        {[[null, "Tutte"] as const, ...state.work.folders.map((f) => [f, f] as const), ["", "Senza cartella"] as const].map(([v, l]) => (
          <button key={String(v)} onClick={() => (folder === v && v ? folderMenu(v) : setFolder(v))}
            className={`press flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-medium ${folder === v ? "bg-tint text-white" : "bg-ios-cell"}`}>
            {v !== null && <Folder size={14} />} {l}
            <span className="opacity-70">{v === null ? notes.length : notes.filter((n) => n.folder === v).length}</span>
          </button>
        ))}
      </div>
      {tags.length > 0 && (
        <div className="snap-x mb-4 gap-1.5 px-4">
          {tags.map((t) => <button key={t} className={`tag whitespace-nowrap ${tag === t ? "ring-2 ring-ios-label/40" : ""}`} style={tagStyle(t)} onClick={() => setTag(tag === t ? null : t)}>{t}</button>)}
        </div>
      )}
      {pinned.length > 0 && <Section header="Fissate">{pinned.map(cell)}</Section>}
      {rest.length > 0 && <Section header={pinned.length ? "Note" : undefined} footer="Scorri a destra per fissare, a sinistra per eliminare.">{rest.map(cell)}</Section>}
      {list.length === 0 && (
        <Section><div className="row-wrap"><Empty icon={NotebookPen} title={q ? "Nessun risultato" : "Nessuna nota"} text={q ? undefined : "Tocca la matita in basso per scrivere la prima."} action={!q ? <button className="btn-tinted" onClick={create}><SquarePen size={16} /> Nuova nota</button> : undefined} /></div></Section>
      )}
    </Screen>
  );
}
