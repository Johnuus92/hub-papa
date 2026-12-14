"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { CATALOG_SIZE } from "@/lib/news-catalog";
import NewsCatalog from "./NewsCatalog";

/** catalogOpen: elenco dei siti già aperto (configurazione guidata). */
export default function SourceManager({ catalogOpen = false }: { catalogOpen?: boolean }) {
  const { state, update } = useHub();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const d = await getJson<{ feedUrl: string; title: string; siteUrl: string }>(`/api/discover?url=${encodeURIComponent(url.trim())}`);
      if (state.news.sources.some((s) => s.feedUrl === d.feedUrl)) {
        setMsg("Questa fonte c'è già.");
      } else {
        update((s) => ({
          ...s,
          news: { ...s.news, sources: [...s.news.sources, { id: newId(), title: d.title, feedUrl: d.feedUrl, siteUrl: d.siteUrl, translate: true }] },
        }));
        setMsg(`Aggiunta: ${d.title}`);
        setUrl("");
      }
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const patch = (id: string, p: Partial<(typeof state.news.sources)[number]>) =>
    update((s) => ({ ...s, news: { ...s.news, sources: s.news.sources.map((x) => (x.id === id ? { ...x, ...p } : x)) } }));
  const remove = (id: string) =>
    update((s) => ({ ...s, news: { ...s.news, sources: s.news.sources.filter((x) => x.id !== id) } }));

  return (
    <div className="flex flex-col gap-4">
      <details open={catalogOpen} className="group rounded-xl border border-line p-3">
        <summary className="cursor-pointer select-none font-medium">Scegli dall&apos;elenco dei siti più seguiti ({CATALOG_SIZE})</summary>
        <div className="mt-3">
          <NewsCatalog />
        </div>
      </details>
      <form onSubmit={add} className="flex flex-col gap-2">
        <label htmlFor="src-url" className="font-medium">Oppure aggiungi un altro sito</label>
        <div className="flex flex-wrap gap-2">
          <input id="src-url" className="input min-w-64 flex-1" placeholder="Indirizzo del sito o del feed RSS, es. ilsole24ore.com" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn btn-primary" disabled={busy}>{busy ? "Cerco il feed…" : "Aggiungi"}</button>
        </div>
        <p className="text-[0.9em] text-muted">Basta l&apos;indirizzo del sito: il feed RSS viene trovato da solo. Alcuni siti non ne hanno uno pubblico.</p>
        {msg && <p role="status">{msg}</p>}
      </form>

      {state.news.sources.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {state.news.sources.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
              <input className="input min-w-0 flex-1" value={s.title} onChange={(e) => patch(s.id, { title: e.target.value })} aria-label="Nome fonte" />
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5" checked={s.translate} onChange={(e) => patch(s.id, { translate: e.target.checked })} />
                Traduci in italiano
              </label>
              <button className="btn-icon" onClick={() => remove(s.id)} aria-label={`Elimina ${s.title}`}>✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
