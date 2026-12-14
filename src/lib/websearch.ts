import type { SearchEngine } from "./types";

/** Ricerche fuori dall'hub (si aprono in una nuova scheda), usate dalla barra Ctrl+K. */
const ENGINES: Record<SearchEngine, [string, string]> = {
  google: ["Google", "https://www.google.com/search?q="],
  duckduckgo: ["DuckDuckGo", "https://duckduckgo.com/?q="],
  bing: ["Bing", "https://www.bing.com/search?q="],
};

export function webTargets(q: string, engine: SearchEngine): { id: string; label: string; url: string }[] {
  const e = encodeURIComponent(q);
  const [name, base] = ENGINES[engine] ?? ENGINES.google;
  return [
    { id: "web", label: `Cerca sul web (${name})`, url: base + e },
    { id: "news", label: "Cerca nelle notizie (Google News)", url: `https://news.google.com/search?q=${e}&hl=it&gl=IT&ceid=IT:it` },
    { id: "investing", label: "Cerca su Investing", url: `https://it.investing.com/search/?q=${e}` },
    { id: "yahoo", label: "Cerca su Yahoo Finance", url: `https://finance.yahoo.com/lookup?s=${e}` },
    { id: "youtube", label: "Cerca su YouTube", url: `https://www.youtube.com/results?search_query=${e}` },
  ];
}
