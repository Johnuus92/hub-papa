"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { bookItem, usePlayer } from "@/lib/player";
import type { AudiobookSub } from "@/lib/types";

interface Chapter { title: string; url: string; seconds: number }
interface Book { id: string; title: string; author: string; language: string; description: string; totalTime: string; cover: string | null; chapters: Chapter[] }

const LANG: Record<string, string> = { Italian: "Italiano", English: "Inglese", French: "Francese", German: "Tedesco", Spanish: "Spagnolo", Latin: "Latino" };
const SUGGEST = ["Pirandello", "Verga", "Collodi", "Svevo", "Manzoni", "Dante", "Salgari", "Deledda"];

/** Audiolibri gratuiti di LibriVox: ricerca, libreria personale e ripresa dal punto in cui si era arrivati. */
export default function AudiobooksTab() {
  const { state, update } = useHub();
  const { play } = usePlayer();
  const [q, setQ] = useState("");
  const [onlyIt, setOnlyIt] = useState(true);
  const [results, setResults] = useState<Book[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const library = [...state.media.audiobooks].sort((a, b) => b.updatedAt - a.updatedAt);

  async function search(term: string, e?: FormEvent) {
    e?.preventDefault();
    if (!term.trim()) return;
    setQ(term);
    setBusy(true);
    setMsg("");
    try {
      setResults(await getJson<Book[]>(`/api/audiolibri/cerca?q=${encodeURIComponent(term.trim())}`));
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function listen(sub: AudiobookSub) {
    setMsg("");
    try {
      const b = await getJson<Book>(`/api/audiolibri/libro?id=${sub.lvId}`);
      if (!b.chapters.length) throw new Error("Questo audiolibro non ha capitoli da ascoltare");
      const index = Math.min(sub.chapter, b.chapters.length - 1);
      play(bookItem({ id: sub.id, title: sub.title, author: sub.author, artwork: sub.cover, chapters: b.chapters, index, start: sub.position }));
      update((s) => ({
        ...s,
        media: { ...s.media, audiobooks: s.media.audiobooks.map((a) => (a.id === sub.id ? { ...a, chapters: b.chapters.length, updatedAt: Date.now() } : a)) },
      }));
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  function add(b: Book, andPlay: boolean) {
    const existing = state.media.audiobooks.find((a) => a.lvId === b.id);
    const sub: AudiobookSub = existing ?? {
      id: newId(), lvId: b.id, title: b.title, author: b.author, cover: b.cover, language: b.language,
      chapter: 0, position: 0, chapters: 0, updatedAt: nowMs(),
    };
    if (!existing) update((s) => ({ ...s, media: { ...s.media, audiobooks: [sub, ...s.media.audiobooks] } }));
    if (andPlay) listen(sub);
  }

  const remove = (id: string) => update((s) => ({ ...s, media: { ...s.media, audiobooks: s.media.audiobooks.filter((a) => a.id !== id) } }));
  const shown = (results ?? []).filter((b) => !onlyIt || b.language === "Italian");
  const inLib = new Set(state.media.audiobooks.map((a) => a.lvId));

  return (
    <>
      <section className="card flex flex-col gap-3">
        <form onSubmit={(e) => search(q, e)} className="flex flex-wrap gap-2">
          <input className="input min-w-64 flex-1" placeholder="Cerca per titolo o autore, es. I Malavoglia, Pirandello…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca audiolibro" />
          <button className="btn btn-primary" disabled={busy}>{busy ? "Cerco…" : "Cerca"}</button>
        </form>
        <div className="flex flex-wrap items-center gap-2 text-[0.9em]">
          <label className="mr-2 flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={onlyIt} onChange={(e) => setOnlyIt(e.target.checked)} /> Solo in italiano
          </label>
          <span className="text-muted">Prova:</span>
          {SUGGEST.map((s) => (
            <button key={s} type="button" className="chip py-0.5" onClick={() => search(s)}>{s}</button>
          ))}
        </div>
        <p className="text-[0.85em] text-muted">
          Audiolibri gratuiti e legali di LibriVox: classici di pubblico dominio letti da volontari. L&apos;hub ricorda il punto in cui sei arrivato.
        </p>
        {msg && <p role="status">{msg}</p>}
        {results && (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {shown.length === 0 && <li className="text-muted">Nessun risultato{onlyIt && results.length ? " in italiano (togli il filtro per vedere le altre lingue)" : ""}.</li>}
            {shown.slice(0, 20).map((b) => (
              <li key={b.id} className="flex items-start gap-3 rounded-lg border border-line p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {b.cover ? <img src={b.cover} alt="" width={56} height={56} className="rounded-md object-cover" loading="lazy" /> : <span className="h-14 w-14 shrink-0 rounded-md bg-hover" />}
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{b.title}</div>
                  <div className="text-[0.85em] text-muted">{b.author}{b.language ? ` · ${LANG[b.language] ?? b.language}` : ""}{b.totalTime ? ` · ${b.totalTime}` : ""}</div>
                  {b.description && <div className="line-clamp-2 text-[0.85em] text-muted">{b.description}</div>}
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button className="btn btn-primary py-1" onClick={() => add(b, true)}>▶ Ascolta</button>
                  <button className="btn py-1" disabled={inLib.has(b.id)} onClick={() => add(b, false)}>{inLib.has(b.id) ? "In libreria" : "+ Libreria"}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-[1.15em] font-semibold">La mia libreria</h2>
        {library.length === 0 ? (
          <p className="text-muted">Cerca un audiolibro e aggiungilo: qui lo ritrovi pronto a ripartire da dove eri rimasto.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {library.map((a) => {
              const pct = a.chapters ? Math.round((a.chapter / a.chapters) * 100) : 0;
              return (
                <li key={a.id} className="card flex items-center gap-3 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {a.cover ? <img src={a.cover} alt="" width={64} height={64} className="rounded-md object-cover" /> : <span className="h-16 w-16 shrink-0 rounded-md bg-hover" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{a.title}</div>
                    <div className="truncate text-[0.85em] text-muted">{a.author}</div>
                    <div className="text-[0.85em] text-muted">
                      {a.chapter === 0 && a.position === 0 ? "Da iniziare" : `Capitolo ${a.chapter + 1}${a.chapters ? ` di ${a.chapters}` : ""}`}
                    </div>
                    {a.chapters > 0 && (
                      <div className="mt-1 h-1.5 rounded bg-line" aria-hidden>
                        <div className="h-1.5 rounded bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <button className="btn btn-primary py-1" onClick={() => listen(a)}>{a.chapter === 0 && a.position === 0 ? "▶ Inizia" : "▶ Riprendi"}</button>
                    <button className="btn py-1" onClick={() => remove(a.id)} aria-label={`Togli ${a.title}`}>Togli</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/** Ora corrente (fuori dal componente: usata solo nei gestori di clic). */
function nowMs() {
  return Date.now();
}
