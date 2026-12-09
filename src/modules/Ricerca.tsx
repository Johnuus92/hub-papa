"use client";

import { useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";
import type { SearchEngine } from "@/lib/types";

const ENGINES: Record<SearchEngine, string> = {
  google: "https://www.google.com/search?q=",
  duckduckgo: "https://duckduckgo.com/?q=",
  bing: "https://www.bing.com/search?q=",
};

const TARGETS = [
  { id: "web", label: "Web" },
  { id: "news", label: "Notizie" },
  { id: "investing", label: "Investing" },
  { id: "yahoo", label: "Yahoo Finance" },
  { id: "youtube", label: "YouTube" },
] as const;

type Target = (typeof TARGETS)[number]["id"];

function buildUrl(target: Target, q: string, engine: SearchEngine) {
  const e = encodeURIComponent(q);
  switch (target) {
    case "news":
      return `https://news.google.com/search?q=${e}&hl=it&gl=IT&ceid=IT:it`;
    case "investing":
      return `https://it.investing.com/search/?q=${e}`;
    case "yahoo":
      return `https://finance.yahoo.com/lookup?s=${e}`;
    case "youtube":
      return `https://www.youtube.com/results?search_query=${e}`;
    default:
      return ENGINES[engine] + e;
  }
}

export default function Ricerca() {
  const { state } = useHub();
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<Target>("web");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    window.open(buildUrl(target, q.trim(), state.settings.searchEngine), "_blank", "noopener");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cosa vuoi cercare?"
          aria-label="Testo da cercare"
          className="input flex-1"
        />
        <button type="submit" className="btn btn-primary">
          Cerca
        </button>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Dove cercare">
        {TARGETS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={target === t.id}
            onClick={() => setTarget(t.id)}
            className={`chip ${target === t.id ? "chip-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </form>
  );
}
