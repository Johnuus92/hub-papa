"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import { newId, SUGGESTED_LINKS } from "@/lib/defaults";

function faviconFor(url: string) {
  try {
    const host = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${host}&sz=64`;
  } catch {
    return "";
  }
}

function normalizeUrl(raw: string) {
  const t = raw.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export default function LinkRapidi() {
  const { state, update } = useHub();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");

  function add(e: FormEvent) {
    e.preventDefault();
    if (!label.trim() || !url.trim()) return;
    update((s) => ({
      ...s,
      links: [...s.links, { id: newId(), label: label.trim(), url: normalizeUrl(url) }],
    }));
    setLabel("");
    setUrl("");
  }

  function remove(id: string) {
    update((s) => ({ ...s, links: s.links.filter((l) => l.id !== id) }));
  }

  function move(id: string, dir: -1 | 1) {
    update((s) => {
      const links = [...s.links];
      const i = links.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= links.length) return s;
      [links[i], links[j]] = [links[j], links[i]];
      return { ...s, links };
    });
  }

  const suggestions = SUGGESTED_LINKS.filter((x) => !state.links.some((l) => l.url === x.url));
  const quickAdd = (l: { label: string; url: string }) => update((s) => ({ ...s, links: [...s.links, { id: newId(), label: l.label, url: l.url }] }));
  const showSuggest = editing || state.links.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {state.links.length === 0 && <p className="text-muted">Tocca i siti che usi per aggiungerli, oppure scrivi tu un indirizzo.</p>}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {state.links.map((l, i) => (
          <li key={l.id} className="relative">
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg border border-line px-3 py-3 hover:bg-hover"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={faviconFor(l.url)} alt="" width={20} height={20} className="shrink-0" />
              <span className="truncate font-medium">{l.label}</span>
            </a>
            {editing && (
              <div className="mt-1 flex justify-center gap-1">
                <button className="btn-icon" onClick={() => move(l.id, -1)} disabled={i === 0} aria-label={`Sposta ${l.label} prima`}>◀</button>
                <button className="btn-icon" onClick={() => move(l.id, 1)} disabled={i === state.links.length - 1} aria-label={`Sposta ${l.label} dopo`}>▶</button>
                <button className="btn-icon text-red-700" onClick={() => remove(l.id)} aria-label={`Elimina ${l.label}`}>✕</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {showSuggest && suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Siti suggeriti">
          {suggestions.map((x) => (
            <button key={x.id} className="flex items-center gap-1.5 rounded-full border border-dashed border-line px-2.5 py-1 text-[0.9em] hover:border-primary hover:bg-hover" onClick={() => quickAdd(x)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={faviconFor(x.url)} alt="" width={14} height={14} /> + {x.label}
            </button>
          ))}
        </div>
      )}

      {showSuggest && (
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input className="input flex-1" placeholder="Nome (es. Milano Finanza)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Nome del sito" />
          <input className="input flex-[2]" placeholder="Indirizzo (es. milanofinanza.it)" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Indirizzo del sito" />
          <button type="submit" className="btn btn-primary">Aggiungi</button>
        </form>
      )}

      <div className={state.links.length ? "" : "hidden"}>
        <button className="btn" onClick={() => setEditing((v) => !v)}>
          {editing ? "Fatto" : "Modifica siti"}
        </button>
      </div>
    </div>
  );
}
