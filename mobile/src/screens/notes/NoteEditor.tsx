"use client";

import { useEffect, useRef, useState } from "react";
import { CheckSquare, Heading, Info, List, ListOrdered, Pin, Quote, Share, Trash2, Users } from "lucide-react";
import { deleteNote } from "@/lib/notes/shared";
import { NotePresence, NoteSharePanel } from "@/components/notes/NoteShare";
import { useHub } from "@/lib/store";
import { tagStyle } from "@/lib/work";
import type { NoteDoc } from "@/lib/types";
import BlockEditor, { type BlockType } from "@/components/notes/BlockEditor";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { DateRow, Empty, Row, Section, SelectRow, ToggleRow } from "@m/ui/kit";
import { actionSheet, confirm, prompt } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { share } from "@m/system/device";

const ICONS = ["📝", "💡", "📌", "💶", "🏠", "📈", "🧾", "✈️", "🩺", "🚗", "🎁", "📚", "🍝", "⭐"];

export default function NoteEditor({ route }: { route: Route }) {
  const { state, update, session } = useHub();
  const nav = useNav();
  const note = state.work.notes.find((n) => n.id === route.query.id);
  const [info, setInfo] = useState(false);
  const [people, setPeople] = useState(false);
  const setLine = useRef<((t: BlockType) => void) | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (route.query.nuova) setTimeout(() => titleRef.current?.focus(), 450);
  }, [route.query.nuova]);
  if (!note) return <Screen title="Nota"><Empty title="Nota eliminata" /></Screen>;
  const patch = (p: Partial<NoteDoc>) => update((s) => ({ ...s, work: { ...s.work, notes: s.work.notes.map((n) => (n.id === note.id ? { ...n, ...p, updatedAt: Date.now() } : n)) } }));
  const owner = !note.shared || note.sharedOwner === session?.user.id;
  const remove = async () => {
    const title = !note.shared ? "Eliminare la nota?" : owner ? "Eliminare la nota per tutti?" : "Uscire dalla nota?";
    if (!(await confirm({ title, message: note.title || undefined, ok: owner ? "Elimina" : "Esci", destructive: true }))) return;
    nav.pop();
    setTimeout(() => void deleteNote(note, session?.user.id, update).catch(() => {}), 400);
  };
  const tool = (t: BlockType, label: string, Icon: typeof List) => (
    <button className="tap p-1.5 text-tint" onMouseDown={(e) => e.preventDefault()} onTouchStart={(e) => e.preventDefault()} onClick={() => setLine.current?.(t)} aria-label={label}><Icon size={22} /></button>
  );
  const asset = state.portfolios.assets.find((a) => a.id === note.assetId);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <Screen title=""
      right={
        <div className="flex items-center">
          <button className={`tap p-2 ${note.shared ? "text-ios-teal" : "text-tint"}`} aria-label="Modifica insieme ad altri" onClick={() => setPeople(true)}><Users size={21} /></button>
          <button className="tap p-2 text-tint" aria-label="Condividi" onClick={() => share({ title: note.title, text: `${note.title}\n\n${note.body}` })}><Share size={21} /></button>
          <button className="tap p-2 text-tint" aria-label="Dettagli" onClick={() => setInfo(true)}><Info size={22} /></button>
        </div>
      }
      toolbar={
        <>
          {tool("h2", "Titolo", Heading)}
          {tool("ul", "Elenco puntato", List)}
          {tool("ol", "Elenco numerato", ListOrdered)}
          {tool("todo", "Casella da spuntare", CheckSquare)}
          {tool("quote", "Citazione", Quote)}
          <button className="tap p-1.5 text-tint" aria-label="Elimina nota" onClick={remove}><Trash2 size={22} /></button>
        </>
      }
    >
      <div className="px-5 pb-10">
        <p className="pb-2 text-center t-cap text-ios-label2">{fmt(note.updatedAt)}{note.sharedBy && ` · ${note.sharedBy}`}</p>
        {note.shared && <div className="flex justify-center pb-2 t-cap"><NotePresence rowId={note.shared} /></div>}
        <div className="flex items-start gap-2">
          <button className="text-[1.9rem] leading-tight" aria-label="Cambia icona" onClick={() => actionSheet({ title: "Icona della nota", actions: ICONS.map((i) => ({ label: i, onPress: () => patch({ icon: i }) })) })}>{note.icon}</button>
          <textarea ref={titleRef} rows={1} className="min-w-0 flex-1 resize-none bg-transparent t-title1 font-bold outline-none [field-sizing:content]" placeholder="Titolo" value={note.title} onChange={(e) => patch({ title: e.target.value.replace(/\n/g, " ") })} aria-label="Titolo" />
          {note.pinned && <Pin size={16} className="mt-2 text-ios-orange" />}
        </div>
        {(note.tags.length > 0 || note.folder || asset || note.date) && (
          <div className="mb-2 mt-1 flex flex-wrap items-center gap-1.5 t-cap text-ios-label2" onClick={() => setInfo(true)}>
            {note.folder && <span>📁 {note.folder}</span>}
            {note.date && <span>📅 {new Date(note.date + "T12:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>}
            {asset && <span>📈 {asset.name}</span>}
            {note.tags.map((t) => <span key={t} className="tag !py-0" style={tagStyle(t)}>{t}</span>)}
          </div>
        )}
        <div className="reused note-m min-h-[55vh] t-body" data-note-editor>
          <BlockEditor key={note.id} value={note.body} onChange={(body) => patch({ body })} focusRef={setLine} />
        </div>
      </div>

      <Sheet open={people} onClose={() => setPeople(false)} title="Modifica insieme" detent="medium" right={<button className="font-semibold" onClick={() => setPeople(false)}>Fine</button>}>
        <div className="reused px-4 py-4"><NoteSharePanel note={note} onLeft={() => { setPeople(false); nav.pop(); }} /></div>
      </Sheet>

      <Sheet open={info} onClose={() => setInfo(false)} title="Dettagli nota" detent="medium" right={<button className="font-semibold" onClick={() => setInfo(false)}>Fine</button>}>
        <div className="pt-4">
          <Section>
            <ToggleRow title="Fissa in alto" checked={note.pinned} onChange={(v) => patch({ pinned: v })} />
            <SelectRow label="Cartella" value={note.folder} options={[{ value: "", label: "Nessuna" }, ...state.work.folders.map((f) => ({ value: f, label: f }))]} onChange={(v) => patch({ folder: v })} />
            <DateRow label="Giorno collegato" value={note.date ?? ""} onChange={(v) => patch({ date: v || null })} clearable />
            <SelectRow label="Titolo in portafoglio" value={note.assetId ?? ""} options={[{ value: "", label: "Nessuno" }, ...state.portfolios.assets.map((a) => ({ value: a.id, label: a.name }))]} onChange={(v) => patch({ assetId: v || null })} />
          </Section>
          <Section header="Etichette" footer="Tocca un'etichetta per toglierla.">
            {note.tags.length > 0 && (
              <div className="row flex-wrap gap-1.5">
                {note.tags.map((t) => <button key={t} className="tag" style={tagStyle(t)} onClick={() => patch({ tags: note.tags.filter((x) => x !== t) })}>{t} ✕</button>)}
              </div>
            )}
            <Row title={<span className="text-tint">Aggiungi etichetta</span>} onPress={async () => {
              const v = (await prompt({ title: "Nuova etichetta", placeholder: "es. casa", ok: "Aggiungi" }))?.trim();
              if (v && !note.tags.includes(v)) patch({ tags: [...note.tags, v] });
            }} />
          </Section>
          <Section><Row title="Creata" value={fmt(note.createdAt)} /><Row title="Modificata" value={fmt(note.updatedAt)} /></Section>
        </div>
      </Sheet>
    </Screen>
  );
}
